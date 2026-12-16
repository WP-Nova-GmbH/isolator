import {
  countGaps,
  documentKind,
  documentKindLabel,
  documentKindRefs,
} from '@isolator/document-kinds';
import {
  Form,
  Link,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from 'react-router';
import { ConfirmationCard } from '@/components/confirmation-card';
import { DetailLayout } from '@/components/detail-layout';
import { DocumentFields } from '@/components/document-fields';
import { Fact, Facts } from '@/components/facts';
import { FileLink } from '@/components/file-link';
import { FileViewer } from '@/components/file-viewer';
import { EditDialog } from '@/components/form-dialog';
import { FormError } from '@/components/form-error';
import { HistoryList } from '@/components/history-list';
import { LifecycleMenu, type LifecycleAction } from '@/components/lifecycle-menu';
import { PageHeader } from '@/components/page-header';
import { StateBadge } from '@/components/state-badge';
import { Ref } from '@/components/table-parts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api, attempt } from '@/lib/api';
import { historyItems } from '@/lib/audit';
import { usePermissions } from '@/lib/members';
import { documentPayload, type DocumentDetail as IsmsDocument } from '@/lib/documents';

export function documentDetailLoader({ params }: LoaderFunctionArgs) {
  return api<IsmsDocument>(`/documents/${params.id}`);
}

export async function documentDetailAction({ request, params }: ActionFunctionArgs) {
  const form = await request.formData();
  const path = `/documents/${params.id}`;
  const reason = form.get('reason');

  if (form.get('intent') === 'delete') {
    const result = await attempt(() =>
      api(`${path}/deletion`, { method: 'POST', body: { reason } }),
    );
    return result?.error ? result : redirect('/documents');
  }

  return attempt(async () => {
    switch (form.get('intent')) {
      case 'save':
        return api(path, { method: 'PUT', body: documentPayload(form) });
      case 'confirm':
        return api(`${path}/confirmations`, { method: 'POST' });
      case 'start-version':
        return api(`${path}/versions`, { method: 'POST' });
      case 'withdraw':
        return api(`${path}/withdrawal`, { method: 'POST', body: { reason } });
      case 'reinstate':
        return api(`${path}/reinstatement`, { method: 'POST', body: { reason } });
    }
  });
}

function confirmationProps(doc: IsmsDocument) {
  if (doc.state === 'Confirmed') {
    return {
      text: `Version ${doc.version} is in force, confirmed on ${doc.lastConfirmedAt?.slice(0, 10)}.`,
    };
  }
  const text = doc.versionInForce
    ? `Version ${doc.versionInForce} stays in force until you confirm version ${doc.version}.`
    : `Version ${doc.version} takes effect when you confirm it.`;
  // The API refuses these too; saying so here spares the Member the round trip.
  const gaps = countGaps(doc.content);
  return {
    text:
      gaps === 0
        ? text
        : `${text} ${gaps === 1 ? 'It has 1 gap' : `It has ${gaps} gaps`} marked [[TODO: …]] to fill in first.`,
    action: `Confirm version ${doc.version}`,
    disabled: gaps > 0,
  };
}

function lifecycleProps(doc: IsmsDocument) {
  if (doc.withdrawnAt) {
    return {
      title: 'Withdrawn Document',
      text: 'Reinstate this Document if it applies again.',
      actions: [
        {
          intent: 'reinstate',
          label: 'Reinstate Document',
          prompt: 'Why does this Document apply again?',
        },
      ],
    };
  }
  const actions: LifecycleAction[] = [
    { intent: 'withdraw', label: 'Withdraw Document', prompt: 'Why no longer in force?' },
  ];
  if (doc.deletable) {
    actions.push({
      intent: 'delete',
      label: 'Delete Document',
      prompt: 'Why was this made by mistake?',
      destructive: true,
    });
  }
  return {
    title: 'Withdraw or delete',
    text: doc.deletable
      ? 'Withdraw this Document when it no longer applies. Delete it if it was made by mistake.'
      : 'Withdraw this Document when it no longer applies. It is on record, so it can’t be deleted.',
    actions,
  };
}

function versionItems(doc: IsmsDocument) {
  return doc.versions.map((version) => ({
    title: `Version ${version.version}, ${version.datedOn ? `dated ${version.datedOn}` : 'date unknown'}`,
    meta: [
      `Added by ${version.createdBy}, ${version.createdAt.slice(0, 10)}`,
      version.confirmedAt &&
        `Confirmed by ${version.confirmedBy}, ${version.confirmedAt.slice(0, 10)}`,
    ]
      .filter(Boolean)
      .join('. '),
  }));
}

type FileOfVersion = NonNullable<IsmsDocument['upload']>;

/**
 * The file a version had from before Documents were written here. It stays readable, but a
 * Document no longer takes a new one.
 */
function FileSection({ version, upload }: { version: number; upload: FileOfVersion }) {
  return (
    <section aria-label="File" className="flex flex-col gap-3">
      <h2>File for version {version}</h2>
      <div className="min-w-0">
        <FileLink file={upload} />
      </div>
      <FileViewer key={upload.id} file={upload} />
    </section>
  );
}

/** The kind with the clauses and controls it is relevant to. */
function KindFact({ kind }: { kind: string }) {
  const entry = documentKind(kind);
  const refs = entry ? documentKindRefs(entry) : [];
  return (
    <>
      {documentKindLabel(kind)}
      {refs.length > 0 && <Ref className="block">{refs.join(' ')}</Ref>}
    </>
  );
}

export function DocumentDetail() {
  const doc = useLoaderData<typeof documentDetailLoader>();
  const result = useActionData<typeof documentDetailAction>();
  const navigation = useNavigation();
  const withdrawn = doc.withdrawnAt !== null;
  const draft = doc.state === 'Draft';
  const { canEdit } = usePermissions();
  const locked = withdrawn || !canEdit;

  return (
    <>
      <PageHeader
        title={doc.title}
        eyebrow={
          <div className="text-muted-foreground">
            {documentKindLabel(doc.kind)}, version {doc.version}
          </div>
        }
        back={{ to: '/documents', label: 'Documents' }}
        actions={
          <>
            <StateBadge kind="document" state={doc.state} />
            {!locked && (
              <EditDialog title={`Edit version ${doc.version}`} size="xl">
                <DocumentFields document={doc} contentLocked={!draft} />
              </EditDialog>
            )}
            <LifecycleMenu {...lifecycleProps(doc)} />
          </>
        }
      />
      <FormError message={result?.error} />
      {withdrawn && (
        <Alert>
          <AlertTitle>Withdrawn on {doc.withdrawnAt?.slice(0, 10)}</AlertTitle>
          <AlertDescription>{doc.withdrawnReason}</AlertDescription>
        </Alert>
      )}

      <DetailLayout
        aside={
          <>
            {!withdrawn && <ConfirmationCard {...confirmationProps(doc)} />}
            {!locked && !draft && (
              <Form method="post">
                <Button
                  type="submit"
                  name="intent"
                  value="start-version"
                  variant="outline"
                  className="w-full"
                  disabled={navigation.state !== 'idle'}
                >
                  Start version {doc.version + 1}
                </Button>
              </Form>
            )}
            <Card aria-label="Versions" className="flex flex-col gap-3">
              <h2>Versions</h2>
              <HistoryList items={versionItems(doc)} />
              {doc.versions
                .filter((version) => version.upload && version.version !== doc.version)
                .map((version) => (
                  <div key={version.version} className="flex flex-col items-start gap-0.5">
                    <span className="text-xs text-muted-foreground">
                      File of version {version.version}
                    </span>
                    <FileLink file={version.upload!} />
                  </div>
                ))}
            </Card>
            <Card aria-label="Used as Evidence" className="flex flex-col gap-3">
              <h2>Used as Evidence</h2>
              {doc.usedAsEvidence.map((entry) => (
                <div key={entry.ref} className="flex items-center gap-2">
                  <Ref>{entry.ref}</Ref>
                  <Link to={`/soa/${entry.ref}`} className="hover:underline">
                    {entry.title}
                  </Link>
                </div>
              ))}
              {doc.usedAsEvidence.length === 0 && (
                <p className="text-muted-foreground">Not linked to an SoA entry yet.</p>
              )}
            </Card>
            <Card aria-label="History" className="flex flex-col gap-3">
              <h2>History</h2>
              <HistoryList items={historyItems(doc.history)} />
            </Card>
          </>
        }
      >
        <section aria-label="Document">
          <Facts>
            <Fact label="Kind">
              <KindFact kind={doc.kind} />
            </Fact>
            <Fact label="Owner">{doc.ownerName}</Fact>
            <Fact label="Source date" empty="Unknown">
              {doc.datedOn}
            </Fact>
          </Facts>
        </section>
        {/* A version that is only a file needs no empty Content above it. */}
        {(doc.content || !doc.upload) && (
          <section aria-label="Content" className="flex flex-col gap-3">
            <h2>Content</h2>
            {doc.content ? (
              <div className="break-words whitespace-pre-wrap">{doc.content}</div>
            ) : (
              <p className="text-muted-foreground">No content yet.</p>
            )}
          </section>
        )}
        {doc.upload && <FileSection version={doc.version} upload={doc.upload} />}
      </DetailLayout>
    </>
  );
}
