import { TokenRefused, type CheckIn } from './isolator';

const MINUTE = 60_000;

/**
 * Scans are at least this far apart, even if Isolator keeps asking. Shorter than a check-in, so a
 * scan someone asks for right after another still goes out at the next check-in.
 */
export const MIN_SCAN_GAP = MINUTE / 2;
/** After a scan that failed to arrive, the agent waits this long before it tries again. */
export const FAILED_SCAN_GAP = 5 * MINUTE;
/** How long to wait after Isolator refused the token, which only someone in Isolator can fix. */
export const REFUSED_WAIT = 60 * MINUTE;
const MAX_BACKOFF = 15 * MINUTE;

export interface DaemonDeps {
  checkIn(): Promise<CheckIn>;
  /** Collects a report and sends it, returning Isolator's answer. */
  scan(): Promise<string>;
  log(line: string): void;
  now(): number;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * The agent's loop, one step at a time: check in, scan if Isolator asks for one, and say how
 * long to wait before the next step. A failure never stops the agent; it waits longer instead.
 */
export function createDaemon(deps: DaemonDeps) {
  let nextScanAt = -Infinity;
  let failures = 0;

  async function step(): Promise<number> {
    let answer: CheckIn;
    try {
      answer = await deps.checkIn();
    } catch (error) {
      failures++;
      if (error instanceof TokenRefused) {
        deps.log(`Isolator refused the token: ${error.message} Trying again in an hour.`);
        return REFUSED_WAIT;
      }
      const wait = Math.min(MAX_BACKOFF, 30_000 * 2 ** (failures - 1));
      deps.log(
        `Can’t reach Isolator: ${errorText(error)} Trying again in ${Math.round(wait / 1000)} s.`,
      );
      return wait;
    }

    if (failures > 0) deps.log('Reached Isolator again.');
    failures = 0;

    if (answer.scanDue && deps.now() >= nextScanAt) {
      const started = deps.now();
      try {
        deps.log((await deps.scan()).trim());
        nextScanAt = started + MIN_SCAN_GAP;
      } catch (error) {
        deps.log(`The scan failed: ${errorText(error)}`);
        nextScanAt = started + FAILED_SCAN_GAP;
      }
    }
    return Math.min(60 * MINUTE, Math.max(15_000, answer.checkInSeconds * 1000));
  }

  return { step };
}

/** Waits a little more or less than asked, so many servers don't check in in step. */
export function jitter(ms: number, random = Math.random) {
  return Math.round(ms * (0.9 + random() * 0.2));
}
