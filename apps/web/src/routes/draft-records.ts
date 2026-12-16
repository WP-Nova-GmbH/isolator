import type { LoaderFunctionArgs } from 'react-router';
import { api, ApiError } from '@/lib/api';
import type { Asset } from '@/lib/assets';
import type { IsmsDocument } from '@/lib/documents';
import type { Incident } from '@/lib/incidents';
import { draftTemplate } from '@/lib/drafts';
import type { LoadedRecords } from '@/lib/drafts/records';
import type { Nonconformity } from '@/lib/nonconformities';
import type { RecordSource } from '@/lib/drafts/types';
import type { Risk, RiskAssessmentList, RiskCriteria } from '@/lib/risks';
import type { SoaEntry } from '@/lib/soa';
import type { Supplier } from '@/lib/suppliers';

const sources: Record<RecordSource, () => Promise<Partial<LoadedRecords>>> = {
  assets: async () => ({ assets: await api<Asset[]>('/assets') }),
  suppliers: async () => ({ suppliers: await api<Supplier[]>('/suppliers') }),
  soa: async () => ({ soa: await api<SoaEntry[]>('/soa') }),
  // Open risks only, which is what the endpoint returns without ?state=closed.
  risks: async () => ({ risks: await api<Risk[]>('/risks') }),
  riskCriteria: async () => ({ riskCriteria: await api<RiskCriteria>('/risk-criteria') }),
  riskAssessments: async () => ({
    riskAssessments: await api<RiskAssessmentList>('/risk-assessments'),
  }),
  nonconformities: async () => ({
    nonconformities: await api<Nonconformity[]>('/nonconformities'),
  }),
  incidents: async () => ({ incidents: await api<Incident[]>('/incidents') }),
  documents: async () => ({ documents: await api<IsmsDocument[]>('/documents') }),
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
    // Whether a risk is above the acceptance threshold depends on the criteria.
    const needs = new Set(template.needs);
    if (needs.has('risks')) needs.add('riskCriteria');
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
