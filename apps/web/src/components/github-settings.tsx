import { useState } from 'react';
import { columnHelper, DataTable } from '@/components/data-table';
import { FormDialog, FormDialogBody, FormDialogFooter } from '@/components/form-dialog';
import { FormError } from '@/components/form-error';
import { SectionHeader } from '@/components/page-header';
import { dataCell, mainCell } from '@/components/table-parts';
import { Button } from '@/components/ui/button';
import type { GitHubInstallation, GitHubStatus } from '@/lib/github';
import { useFormFetcher } from '@/lib/use-form-fetcher';

/** Explains what the Isolator app on GitHub may do, and sends the Administrator there. */
function ConnectDialog({ installUrl, onClose }: { installUrl: string; onClose: () => void }) {
  return (
    <FormDialog title="Connect GitHub" onClose={onClose}>
      <FormDialogBody>
        <p>
          On GitHub, install the Isolator app on your organization or account, and choose which
          repositories it may read. You come back here once GitHub has confirmed it’s you. Your
          GitHub account has to administer every repository the app may read, as an owner of the
          organization does.
        </p>
        <div className="flex flex-col gap-1.5">
          <p className="font-medium">The app can only read:</p>
          <ul className="list-disc pl-5 text-muted-foreground">
            <li>the repositories’ files, so GitHub lists their dependencies and versions</li>
            <li>their Dependabot alerts, which name the vulnerable ones</li>
            <li>their names and settings, which every GitHub app can read</li>
          </ul>
        </div>
        <p className="text-muted-foreground">
          It changes nothing on GitHub. Change the repositories it may read, or remove it, under the
          installed GitHub apps in your organization’s or account’s settings on GitHub.
        </p>
      </FormDialogBody>
      <FormDialogFooter>
        <Button type="button" onClick={() => window.location.assign(installUrl)}>
          Continue on GitHub
        </Button>
      </FormDialogFooter>
    </FormDialog>
  );
}

/** Isolator stops reading the account's repositories; their links to assets go. */
function DisconnectDialog({
  installation,
  onClose,
}: {
  installation: GitHubInstallation;
  onClose: () => void;
}) {
  const fetcher = useFormFetcher(onClose);
  const linked = installation.linkedRepositories;

  return (
    <FormDialog title={`Disconnect ${installation.account}`} onClose={onClose}>
      <fetcher.Form method="post" preventScrollReset className="contents">
        <FormDialogBody>
          <FormError message={fetcher.data?.error} />
          <input type="hidden" name="id" value={installation.installationId} />
          <p>
            Isolator stops reading {installation.account}’s repositories.
            {linked > 0 &&
              ` ${linked === 1 ? 'The repository' : `The ${linked} repositories`} linked to assets ${linked === 1 ? 'is' : 'are'} unlinked.`}{' '}
            Their scans so far stay on record.
          </p>
          <p className="text-muted-foreground">
            The Isolator app stays installed on GitHub. Remove it there, under the installed GitHub
            apps in {installation.account}’s settings.
          </p>
        </FormDialogBody>
        <FormDialogFooter cancelLabel="Keep">
          <Button
            type="submit"
            name="intent"
            value="disconnect-github"
            variant="destructive"
            disabled={fetcher.state !== 'idle'}
          >
            Disconnect
          </Button>
        </FormDialogFooter>
      </fetcher.Form>
    </FormDialog>
  );
}

function DisconnectButton({ installation }: { installation: GitHubInstallation }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="ghost" size="xs" onClick={() => setOpen(true)}>
        Disconnect
      </Button>
      {open && <DisconnectDialog installation={installation} onClose={() => setOpen(false)} />}
    </>
  );
}

const column = columnHelper<GitHubInstallation>();

const columns = column.columns([
  column.accessor('account', {
    header: 'GitHub account',
    meta: { className: mainCell },
    cell: ({ row: { original } }) => (
      <a
        href={`https://github.com/${original.account}`}
        target="_blank"
        rel="noreferrer"
        className="font-medium hover:underline"
      >
        {original.account}
      </a>
    ),
  }),
  column.accessor('linkedRepositories', {
    header: 'Repositories linked',
    meta: { className: dataCell },
  }),
  column.accessor('connectedByName', { header: 'Connected by' }),
  column.accessor((row) => row.connectedAt.slice(0, 10), {
    id: 'connected',
    header: 'Connected',
    meta: { className: dataCell },
  }),
]);

const actions = column.display({
  id: 'actions',
  header: () => <span className="sr-only">Actions</span>,
  meta: { className: 'py-0 text-right' },
  cell: ({ row }) => <DisconnectButton installation={row.original} />,
});

/**
 * The GitHub accounts whose repositories Isolator reads, so a software asset can link to its
 * source code. Connecting one is an Administrator's setting.
 */
export function GitHubSettings({
  status,
  canAdminister,
}: {
  status: GitHubStatus;
  canAdminister: boolean;
}) {
  const [connecting, setConnecting] = useState(false);
  const installUrl = status.available ? status.installUrl : null;

  return (
    <section aria-label="GitHub" className="flex flex-col gap-3">
      <SectionHeader title="GitHub">
        {canAdminister && installUrl && (
          <Button type="button" variant="outline" onClick={() => setConnecting(true)}>
            Connect GitHub
          </Button>
        )}
      </SectionHeader>
      {!status.available ? (
        <p className="text-muted-foreground">
          GitHub isn’t set up on this install of Isolator. Its Operator adds the GitHub App’s keys
          to isolator.env, as the deployment guide describes.
        </p>
      ) : (
        <>
          {!installUrl && (
            <p className="text-muted-foreground">
              Isolator can’t reach GitHub right now, so no account can be connected.
            </p>
          )}
          <DataTable
            columns={canAdminister ? [...columns, actions] : columns}
            data={status.installations}
            getRowId={(row) => String(row.installationId)}
            paramPrefix="github-"
            emptyText="No GitHub account connected. Connect one to link software assets to the repositories holding their source code, so Isolator checks their dependencies for known vulnerabilities."
          />
        </>
      )}
      {connecting && installUrl && (
        <ConnectDialog installUrl={installUrl} onClose={() => setConnecting(false)} />
      )}
    </section>
  );
}
