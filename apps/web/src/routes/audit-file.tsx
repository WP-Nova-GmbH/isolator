import { Fragment } from 'react';
import { useLoaderData } from 'react-router';
import { PageHeader } from '@/components/page-header';
import { DataCell, MainCell, RecordLink, TextLink } from '@/components/table-parts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '@/lib/api';
import type { Asset } from '@/lib/assets';
import type { Incident } from '@/lib/incidents';
import {
  readinessData,
  readinessGroups,
  readinessSummary,
  type ReadinessSummary,
} from '@/lib/readiness';
import type { EvidenceItem } from '@/lib/soa';
import type { Supplier } from '@/lib/suppliers';

export async function auditFileLoader() {
  const [data, assets, suppliers, incidents, evidence] = await Promise.all([
    readinessData(),
    api<Asset[]>('/assets'),
    api<Supplier[]>('/suppliers'),
    api<Incident[]>('/incidents'),
    api<EvidenceItem[]>('/evidence'),
  ]);
  return { ...data, assets, suppliers, incidents, evidence };
}

type AuditFileData = Awaited<ReturnType<typeof auditFileLoader>>;

function parts(data: AuditFileData) {
  const { soa, risks, assets, suppliers, incidents, nonconformities, documents, evidence } = data;
  return [
    {
      links: [{ label: 'Statement of Applicability', to: '/soa' }],
      format: 'PDF',
      included: `${soa.length} entries`,
      unconfirmed: soa.filter((entry) => !entry.confirmation).length,
    },
    {
      links: [{ label: 'Risk register and Risk assessments', to: '/risks' }],
      format: 'PDF',
      included: `${risks.length} risks`,
      unconfirmed: risks.filter((risk) => !risk.confirmation).length,
    },
    {
      links: [
        { label: 'Assets', to: '/assets' },
        { label: 'Suppliers', to: '/suppliers' },
      ],
      format: 'PDF',
      included: `${assets.length + suppliers.length} records`,
      unconfirmed: null,
    },
    {
      links: [
        { label: 'Incidents', to: '/incidents' },
        { label: 'Nonconformities', to: '/nonconformities' },
      ],
      format: 'PDF',
      included: `${incidents.length + nonconformities.length} records`,
      unconfirmed: null,
    },
    {
      links: [{ label: 'Documents', to: '/documents' }],
      format: 'Original files',
      included: `${documents.length} Documents`,
      unconfirmed: documents.filter((document) => document.versionInForce === null).length,
    },
    {
      links: [{ label: 'Evidence', to: '/evidence' }],
      format: 'Original files',
      included: `${evidence.length} items`,
      unconfirmed: null,
    },
    {
      links: [{ label: 'Audit trail', to: '/audit-trail' }],
      format: 'CSV',
      included: 'Every change',
      unconfirmed: null,
    },
  ];
}

/** What the Readiness checklist still lacks: gaps first, then what only a Member can settle. */
function ChecklistNotice({ missing, review }: Pick<ReadinessSummary, 'missing' | 'review'>) {
  if (missing.length === 0 && review.length === 0) return null;
  const items = (count: number) => (count === 1 ? '1 item' : `${count} items`);
  const needs = review.length === 1 ? 'needs' : 'need';
  const toReview = `${items(review.length)} ${needs} your review`;
  return (
    <Alert>
      <AlertTitle>
        {missing.length > 0
          ? `${items(missing.length)} on the Readiness checklist ${missing.length === 1 ? 'is' : 'are'} missing`
          : `${items(review.length)} on the Readiness checklist ${needs} your review`}
      </AlertTitle>
      <AlertDescription>
        {missing.length > 0 && (
          <p>{missing.map((item) => `${item.ref} ${item.title}`).join(', ')}.</p>
        )}
        <p>
          {review.length > 0 &&
            (missing.length > 0
              ? `${toReview} as well, which Isolator can’t check from your records. `
              : 'Isolator can’t check them from your records. ')}
          <TextLink to="/">Open the checklist</TextLink>
        </p>
      </AlertDescription>
    </Alert>
  );
}

export function AuditFile() {
  const data = useLoaderData<typeof auditFileLoader>();
  const items = readinessGroups(data).flatMap((group) => group.items);
  const { missing, review } = readinessSummary(items);

  return (
    <>
      <PageHeader
        title="Audit file"
        description="Everything you show the certification body."
      />

      <ChecklistNotice missing={missing} review={review} />

      <Alert>
        <AlertTitle>Export not built yet</AlertTitle>
        <AlertDescription>
          For now, the Audit trail exports as CSV and each file downloads from its record.
        </AlertDescription>
      </Alert>

      <section className="flex flex-col gap-3">
        <h2>What goes in</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Part</TableHead>
              <TableHead>Format</TableHead>
              <TableHead>Included</TableHead>
              <TableHead>Unconfirmed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {parts(data).map((part) => (
              <TableRow key={part.links[0].to}>
                <MainCell>
                  {part.links.map((link, index) => (
                    <Fragment key={link.to}>
                      {index > 0 && ' and '}
                      <RecordLink to={link.to}>{link.label}</RecordLink>
                    </Fragment>
                  ))}
                </MainCell>
                <TableCell>{part.format}</TableCell>
                <DataCell>{part.included}</DataCell>
                <DataCell>{part.unconfirmed ?? 'None needed'}</DataCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </>
  );
}
