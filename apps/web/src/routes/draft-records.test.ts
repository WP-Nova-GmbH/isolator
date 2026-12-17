import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoaderFunctionArgs } from 'react-router';

// The real module signs requests in with Clerk; here each path answers with its own name, unless
// a test makes every request fail.
const requested: string[] = [];
let failure: unknown;
vi.mock('@/lib/api', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      readonly status: number,
      message: string,
    ) {
      super(message);
    }
  },
  api: async (path: string) => {
    requested.push(path);
    if (failure) throw failure;
    return path === '/risk-criteria' ? { acceptanceThreshold: 8 } : [{ path }];
  },
}));

const { ApiError } = await import('@/lib/api');
const { draftRecordsLoader } = await import('./draft-records');

const load = (kind: string) => draftRecordsLoader({ params: { kind } } as unknown as LoaderFunctionArgs);

describe('the records a draft loads', () => {
  beforeEach(() => {
    requested.length = 0;
    failure = undefined;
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
        suppliers: [{ path: '/suppliers' }, { path: '/suppliers?state=ended' }],
      },
    });
  });

  it('fail softly for a kind without a draft', async () => {
    expect(await load('nothing')).toEqual({ error: 'This kind of Document has no draft.' });
    expect(requested).toEqual([]);
  });

  it('bring the scans through the assets for a kind that reads them, and nothing a kind doesn’t need', async () => {
    await load('monitoring_plan');
    expect(requested).toEqual(['/assets']);
  });

  it('say why they couldn’t be loaded, in the API’s words when it refused, and send an ended session to sign-in', async () => {
    failure = new ApiError(403, 'You are not a Member of an Organization yet.');
    expect(await load('scope')).toEqual({ error: 'You are not a Member of an Organization yet.' });

    failure = new ApiError(503, 'Service Unavailable');
    expect(await load('scope')).toEqual({ error: 'Your records couldn’t be loaded. Try again.' });

    failure = new Response(null, { status: 302, headers: { location: '/sign-in' } });
    await expect(load('scope')).rejects.toBe(failure);
  });
});
