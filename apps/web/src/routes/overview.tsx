import { InfoIcon } from 'lucide-react';
import { Fragment } from 'react';
import { Link, useLoaderData } from 'react-router';
import { PageHeader } from '@/components/page-header';
import { StateBadge } from '@/components/state-badge';
import { GroupRow, MainCell, NoValue, Ref, TextLink } from '@/components/table-parts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { api } from '@/lib/api';
import { longDate } from '@/lib/dates';
import { useAppData } from '@/lib/members';
import {
  documentationLabels,
  nextStep,
  readinessData,
  readinessGroups,
  readinessSummary,
  type ReadinessGroup,
  type ReadinessItem,
} from '@/lib/readiness';
import type { EvidenceItem } from '@/lib/soa';

export async function overviewLoader() {
  const [data, evidence] = await Promise.all([readinessData(), api<EvidenceItem[]>('/evidence')]);
  return { ...data, evidence };
}

export function Overview() {
  const data = useLoaderData<typeof overviewLoader>();
  const { me } = useAppData();
  const groups = readinessGroups(data);
  const items = groups.flatMap((group) => group.items);
  const { tracked, done, drafted, missing, review } = readinessSummary(items);
  const expired = data.evidence.find((item) => item.state === 'Expired');
  const next = nextStep(data, items);

  return (
    <>
      <PageHeader
        title="Overview"
        description={`What ${me.organizationName} still needs for its ISO/IEC 27001:2022 certificate.`}
      />

      {expired?.expiresOn && (
        <Alert variant="destructive">
          <AlertTitle>
            Evidence for {expired.ref} expired on {longDate(expired.expiresOn)}
          </AlertTitle>
          <AlertDescription>Replace “{expired.title}” with something current.</AlertDescription>
        </Alert>
      )}

      <section aria-label="Readiness summary" className="flex flex-wrap gap-3">
        <Card aria-label="Readiness" className="flex flex-[2_1_23.75rem] flex-col gap-3.5">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-muted-foreground">Readiness</span>
            <span className="text-[1.75rem] leading-8 font-semibold tracking-[-0.02em] tabular-nums">
              {done} of {tracked} done
            </span>
          </div>
          <div
            role="img"
            aria-label={`${done} done, ${drafted} drafted, ${missing.length} missing`}
            className="flex h-2 gap-0.75"
          >
            <span className="min-w-2 rounded-full bg-success" style={{ flex: `${done} 1 0` }} />
            <span className="min-w-2 rounded-full bg-info" style={{ flex: `${drafted} 1 0` }} />
            <span
              className="min-w-2 rounded-full bg-neutral-subtle"
              style={{ flex: `${missing.length} 1 0` }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StateBadge kind="readiness" state="Done" label={`${done} Done`} />
            <StateBadge kind="readiness" state="Drafted" label={`${drafted} Drafted`} />
            <StateBadge kind="readiness" state="Missing" label={`${missing.length} Missing`} />
            <StateBadge
              kind="readiness"
              state="Review needed"
              label={`${review.length} to review`}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Counts what Isolator can check in your records. What is to review needs your own
            judgement, and a complete checklist doesn’t guarantee the certificate.
          </p>
        </Card>
        <Card
          aria-label="Next step"
          className="flex flex-[1_1_16.25rem] flex-col items-start gap-2 border-transparent bg-selected"
        >
          <span className="text-xs font-medium text-muted-foreground">Next step</span>
          <p>{next.text}</p>
          <Button asChild className="mt-auto">
            <Link to={next.to}>{next.label}</Link>
          </Button>
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2>Readiness checklist</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ref</TableHead>
              <TableHead>Requirement</TableHead>
              <TableHead>
                <DocumentationHeading />
              </TableHead>
              <TableHead>Where</TableHead>
              <TableHead>State</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => (
              <ReadinessRows key={group.title} group={group} />
            ))}
          </TableBody>
        </Table>
      </section>
    </>
  );
}

function DocumentationHeading() {
  return (
    <span className="inline-flex items-center gap-1">
      Documentation
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label="What the documentation labels mean"
            className="rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <InfoIcon className="size-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="flex-col items-start gap-1">
          <p>
            <strong>Required:</strong> the standard asks for it to be documented.
          </p>
          <p>
            <strong>Expected:</strong> the standard prescribes no document, but you keep one here
            to show the auditor what you did.
          </p>
          <p>
            <strong>Conditional:</strong> documented where the situation calls for it, or as far
            as your ISMS needs it.
          </p>
          <p>
            <strong>Optional:</strong> no document of its own. Other records show it, and the
            requirement itself still applies.
          </p>
        </TooltipContent>
      </Tooltip>
    </span>
  );
}

function ReadinessRows({ group }: { group: ReadinessGroup }) {
  return (
    <>
      <GroupRow colSpan={5}>{group.title}</GroupRow>
      {group.items.map((item) => (
        <TableRow key={item.id}>
          <TableCell>
            <Ref>{item.ref}</Ref>
          </TableCell>
          <MainCell>{item.title}</MainCell>
          <TableCell>
            <Documentation item={item} />
          </TableCell>
          <TableCell>
            {item.where.length === 0 ? (
              <NoValue>Manual review</NoValue>
            ) : (
              item.where.map((link, index) => (
                <Fragment key={link.to}>
                  {index > 0 && ' and '}
                  <TextLink to={link.to}>{link.label}</TextLink>
                </Fragment>
              ))
            )}
          </TableCell>
          <TableCell>
            <StateBadge kind="readiness" state={item.state} />
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

/** Plain text, so it never reads as a state. */
function Documentation({ item: { documentation } }: { item: ReadinessItem }) {
  if (!documentation) {
    return (
      <span className="text-muted-foreground">
        <span aria-hidden>—</span>
        <span className="sr-only">Decided per control in the SoA</span>
      </span>
    );
  }
  // Required and Expected both need a Document, so they read alike.
  const needsDocument = documentation === 'required' || documentation === 'expected';
  return (
    <span className={needsDocument ? undefined : 'text-muted-foreground'}>
      {documentationLabels[documentation]}
    </span>
  );
}
