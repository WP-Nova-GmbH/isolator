import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoaderFunctionArgs } from 'react-router';

// The real module signs requests in with Clerk; here each path answers with its own name.
const requested: string[] = [];
vi.mock('@/lib/api', () => ({
  ApiError: class ApiError extends Error {},
  api: async (path: string) => {
    requested.push(path);
    return path === '/risk-criteria' ? { acceptanceThreshold: 8 } : [{ path }];
  },
}));

const { draftRecordsLoader } = await import('./draft-records');

const load = (kind: string) => draftRecordsLoader({ params: { kind } } as unknown as LoaderFunctionArgs);

describe('the records a draft loads', () => {
  beforeEach(() => {
    requested.length = 0;
  });

  it('bring the risk criteria with the risks, which the threshold figures depend on', async () => {
    const result = await load('performance_report');

    expect(requested).toContain('/risk-criteria');
    expect(result).toMatchObject({ records: { riskCriteria: { acceptanceThreshold: 8 } } });
  });

  it('bring ended Suppliers too, whose reviews still count in a period, and the active ones once', async () => {
    const result = await load('management_review');

    expect(requested.filter((path) => path.startsWith('/suppliers')).sort()).toEqual([
      '/suppliers',
      '/suppliers?state=ended',
    ]);
    expect(result).toMatchObject({
      records: {
        suppliers: [{ path: '/suppliers' }],
        reviewedSuppliers: [{ path: '/suppliers' }, { path: '/suppliers?state=ended' }],
      },
    });
  });

  it('fail softly for a kind without a draft', async () => {
    expect(await load('nothing')).toEqual({ error: 'This kind of Document has no draft.' });
    expect(requested).toEqual([]);
  });
});
