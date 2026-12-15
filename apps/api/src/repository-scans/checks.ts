import type { CheckResult, Severity } from '../server-scans/checks';
import type { RepositoryFacts, VulnerabilityAlert, VulnerabilitySeverity } from './facts';

// Each check is defined once, with an ID that never changes meaning, and links to the Annex A
// controls it says something about. A check that can't run is its own result, never a pass. See
// docs/scans.md. Titles and remedies are our own words. IDs start with "repo-", so they never meet
// a server check's ID in the same asset's Findings.

export interface RepositoryCheck {
  id: string;
  /** What a passing repository is like. */
  title: string;
  severity: Severity;
  /** Annex A references only, never the control text. */
  controls: string[];
  /** What to do when it fails. */
  remedy: string;
  run(facts: RepositoryFacts, scannedAt: Date): CheckResult;
}

const passed = (detail: string): CheckResult => ({ status: 'passed', detail });
const failed = (detail: string): CheckResult => ({ status: 'failed', detail });
const notRun = (detail: string): CheckResult => ({ status: 'not_run', detail });

/** Medium and low vulnerabilities older than this fail. */
export const OLD_VULNERABILITY_DAYS = 90;
const DAY = 24 * 60 * 60 * 1000;

const FIX_REMEDY =
  'Update each listed package to a version that fixes it, or remove it. If one can’t be fixed yet, record a risk and how you handle it until then.';

/** The alerts, or why the vulnerability checks couldn't run. */
function alertsOf(facts: RepositoryFacts): VulnerabilityAlert[] | CheckResult {
  if (facts.error) return notRun(facts.error);
  if (facts.alertsOff) {
    return notRun(
      'Dependabot alerts are off, so GitHub doesn’t say which dependencies are vulnerable.',
    );
  }
  if (!facts.alerts) return notRun(facts.alertsError ?? 'GitHub didn’t list the alerts.');
  return facts.alerts;
}

/** "lodash (GHSA-…), minimist (GHSA-…) and 3 more" */
function listed(alerts: VulnerabilityAlert[]) {
  const named = alerts.slice(0, 3).map((alert) => `${alert.package} (${alert.advisoryId})`);
  const more = alerts.length - named.length;
  if (more > 0) return `${named.join(', ')} and ${more} more`;
  return named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named.at(-1)}` : named[0];
}

function noOpen(severity: VulnerabilitySeverity, label: string) {
  return (facts: RepositoryFacts): CheckResult => {
    const alerts = alertsOf(facts);
    if (!Array.isArray(alerts)) return alerts;
    const open = alerts.filter((alert) => alert.severity === severity);
    if (open.length === 0) return passed(`No open ${label} vulnerability.`);
    return failed(
      `${open.length} open ${label} ${open.length === 1 ? 'vulnerability' : 'vulnerabilities'}: ${listed(open)}.`,
    );
  };
}

export const REPOSITORY_CHECKS: readonly RepositoryCheck[] = [
  {
    id: 'repo-critical-vulnerabilities',
    title: 'No dependency has an open critical vulnerability',
    severity: 'high',
    controls: ['A.8.8'],
    remedy: FIX_REMEDY,
    run: noOpen('critical', 'critical'),
  },
  {
    id: 'repo-high-vulnerabilities',
    title: 'No dependency has an open high vulnerability',
    severity: 'high',
    controls: ['A.8.8'],
    remedy: FIX_REMEDY,
    run: noOpen('high', 'high'),
  },
  {
    id: 'repo-old-vulnerabilities',
    title: `Medium and low vulnerabilities are fixed within ${OLD_VULNERABILITY_DAYS} days`,
    severity: 'low',
    controls: ['A.8.8'],
    remedy: FIX_REMEDY,
    run(facts, scannedAt) {
      const alerts = alertsOf(facts);
      if (!Array.isArray(alerts)) return alerts;
      const old = alerts.filter(
        (alert) =>
          (alert.severity === 'medium' || alert.severity === 'low') &&
          scannedAt.getTime() - new Date(alert.openedAt).getTime() > OLD_VULNERABILITY_DAYS * DAY,
      );
      if (old.length === 0) {
        return passed(
          `No medium or low vulnerability is older than ${OLD_VULNERABILITY_DAYS} days.`,
        );
      }
      return failed(
        `${old.length} open for more than ${OLD_VULNERABILITY_DAYS} days: ${listed(old)}.`,
      );
    },
  },
  {
    id: 'repo-dependabot-alerts',
    title: 'Dependabot alerts are on',
    severity: 'medium',
    controls: ['A.8.8'],
    remedy:
      'In the repository’s settings on GitHub, under Code security, turn on Dependabot alerts. GitHub then matches the dependencies against its advisory database.',
    run(facts) {
      if (facts.error) return notRun(facts.error);
      if (facts.alertsOff) {
        return failed('Dependabot alerts are off, so nobody hears of vulnerable dependencies.');
      }
      if (!facts.alerts) return notRun(facts.alertsError ?? 'GitHub didn’t list the alerts.');
      return passed('Dependabot alerts are on.');
    },
  },
];

export const repositoryChecksById = new Map(REPOSITORY_CHECKS.map((check) => [check.id, check]));

/** Every check's result for one scan. */
export function runRepositoryChecks(facts: RepositoryFacts, scannedAt: Date) {
  return new Map(REPOSITORY_CHECKS.map((check) => [check.id, check.run(facts, scannedAt)]));
}
