import { VERSION } from './version';

/** Where the agent reports to, and the asset's scan token it reports with. */
export interface AgentConfig {
  url: string;
  token: string;
}

/** What Isolator answers when the agent checks in. */
export interface CheckIn {
  /** The asset the token belongs to. */
  asset: string;
  /** Whether Isolator wants a scan now: none today yet, or a Member asked for one. */
  scanDue: boolean;
  /** When to check in next. */
  checkInSeconds: number;
}

/** Isolator doesn't know the token: it was replaced, scans were stopped, or the asset retired. */
export class TokenRefused extends Error {}

export type Fetch = typeof fetch;

const TIMEOUT_MS = 120_000;

function messageOf(body: string) {
  try {
    const parsed = JSON.parse(body) as { message?: unknown };
    return typeof parsed.message === 'string' ? parsed.message : body;
  } catch {
    return body;
  }
}

async function call(
  config: AgentConfig,
  path: string,
  init: { body: string; contentType: string },
  fetchImpl: Fetch,
) {
  const response = await fetchImpl(`${config.url}/api/server-scan/${path}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.token}`,
      'content-type': init.contentType,
      'user-agent': `isolator-agent/${VERSION}`,
    },
    body: init.body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await response.text();
  if (response.status === 401) throw new TokenRefused(messageOf(body));
  if (!response.ok) throw new Error(`Isolator answered ${response.status}: ${messageOf(body)}`);
  return body;
}

/** Tells Isolator the agent is running, and asks whether a scan is due. */
export async function checkIn(config: AgentConfig, fetchImpl: Fetch = fetch): Promise<CheckIn> {
  const body = await call(
    config,
    'check-in',
    { body: JSON.stringify({ version: VERSION }), contentType: 'application/json' },
    fetchImpl,
  );
  return JSON.parse(body) as CheckIn;
}

/** Sends a scan report. Isolator answers with a line saying what it found. */
export function sendReport(config: AgentConfig, report: string, fetchImpl: Fetch = fetch) {
  return call(config, 'reports', { body: report, contentType: 'text/plain' }, fetchImpl);
}
