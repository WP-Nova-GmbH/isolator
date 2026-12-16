import type { LoaderFunctionArgs } from 'react-router';
import { api, ApiError } from '@/lib/api';
import type { Asset } from '@/lib/assets';
import type { IsmsDocument } from '@/lib/documents';
import type { Incident } from '@/lib/incidents';
import { draftTemplate } from '@/lib/drafts';
import type { LoadedRecords } from '@/lib/drafts/records';
import type { Nonconformity } from '@/lib/nonconformities';
import type { RecordSource } from '@/lib/drafts/types';
import type { ApiTask, Risk, RiskAssessmentList, RiskCriteria } from '@/lib/risks';
import type { EvidenceItem, SoaEntry } from '@/lib/soa';
import type { Supplier } from '@/lib/suppliers';

const sources: Record<RecordSource, () => Promise<Partial<LoadedRecords>>> = {
  assets: async () => ({ assets: await api<Asset[]>('/assets') }),
  suppliers: async () => ({ suppliers: await api<Supplier[]>('/suppliers') }),
  soa: async () => ({ soa: await api<SoaEntry[]>('/soa') }),
  // Open risks only, which is what the endpoint returns without ?state=closed. Whether a risk
  // is above the acceptance threshold depends on the criteria, so they always come along.
  risks: async () => {
    const [risks, riskCriteria] = await Promise.all([
      api<Risk[]>('/risks'),
      api<RiskCriteria>('/risk-criteria'),
    ]);
    return { risks, riskCriteria };
  },
  riskAssessments: async () => ({
    riskAssessments: await api<RiskAssessmentList>('/risk-assessments'),
  }),
  nonconformities: async () => ({
    nonconformities: await api<Nonconformity[]>('/nonconformities'),
  }),
  incidents: async () => ({ incidents: await api<Incident[]>('/incidents') }),
  documents: async () => ({ documents: await api<IsmsDocument[]>('/documents') }),
  // Every Task, open or not, of the records still in use.
  tasks: async () => ({ tasks: await api<ApiTask[]>('/tasks') }),
  evidence: async () => ({ evidence: await api<EvidenceItem[]>('/evidence') }),
  // Ended ones too: a review held in a period counts even if its Supplier has ended since. The
  // records keep only the active ones as the Suppliers.
  supplierReviews: async () => {
    const [suppliers, ended] = await Promise.all([
      api<Supplier[]>('/suppliers'),
      api<Supplier[]>('/suppliers?state=ended'),
    ]);
    return { suppliers: [...suppliers, ...ended] };
  },
};

/**
 * The records a kind's draft needs, through the endpoints the pages use, so they are the
 * Organization's own. No page: the draft dialog loads it with a fetcher, and shows a failure
 * itself instead of replacing the page it sits on.
 */
export async function draftRecordsLoader({
  params,
}: LoaderFunctionArgs): Promise<{ records: LoadedRecords } | { error: string }> {
  const template = draftTemplate(params.kind);
  if (!template) return { error: 'This kind of Document has no draft.' };
  try {
    const needs = new Set(template.needs);
    // Supplier reviews load the Suppliers too.
    if (needs.has('supplierReviews')) needs.delete('suppliers');
    const parts = await Promise.all([...needs].map((source) => sources[source]()));
    return { records: Object.assign({}, ...parts) };
  } catch (error) {
    return {
      error:
        error instanceof ApiError && error.status < 500
          ? error.message
          : 'Your records couldn’t be loaded. Try again.',
    };
  }
}
