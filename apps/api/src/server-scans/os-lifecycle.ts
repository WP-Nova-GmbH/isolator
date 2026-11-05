import type { ServerFacts } from './report';

// When each release stops getting security updates for free, as its vendor publishes it: for
// Ubuntu the end of standard support (Ubuntu Pro extends it), for Debian the end of LTS, for Red
// Hat Enterprise Linux and its rebuilds the end of maintenance support. Dates are the last day of
// the month the vendor names. Add a release here when it comes out.

const ubuntu: Record<string, string> = {
  '16.04': '2021-04-30',
  '18.04': '2023-05-31',
  '20.04': '2025-05-31',
  '22.04': '2027-05-31',
  '24.04': '2029-05-31',
  '24.10': '2025-07-31',
  '25.04': '2026-01-31',
  '25.10': '2026-07-31',
  '26.04': '2031-05-31',
};

const debian: Record<string, string> = {
  '9': '2022-06-30',
  '10': '2024-06-30',
  '11': '2026-08-31',
  '12': '2028-06-30',
  '13': '2030-06-30',
};

const enterpriseLinux: Record<string, string> = {
  '7': '2024-06-30',
  '8': '2029-05-31',
  '9': '2032-05-31',
  '10': '2035-05-31',
};

const centos: Record<string, string> = { '7': '2024-06-30', '8': '2021-12-31' };
const centosStream: Record<string, string> = { '8': '2024-05-31', '9': '2027-05-31' };
const amazonLinux: Record<string, string> = { '2': '2026-06-30', '2023': '2029-06-30' };

const major = (version: string) => version.split('.')[0];

/** The last day of free security updates for the release, or null if Isolator doesn't know it. */
export function supportEnds(os: NonNullable<ServerFacts['os']>): string | null {
  const { id, versionId, name } = os;
  switch (id) {
    case 'ubuntu':
      return ubuntu[versionId] ?? null;
    case 'debian':
      return debian[major(versionId)] ?? null;
    case 'rhel':
    case 'rocky':
    case 'almalinux':
      return enterpriseLinux[major(versionId)] ?? null;
    case 'centos':
      return (/stream/i.test(name) ? centosStream : centos)[major(versionId)] ?? null;
    case 'amzn':
      return amazonLinux[versionId] ?? null;
    default:
      return null;
  }
}
