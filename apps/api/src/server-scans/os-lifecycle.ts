import type { ServerFacts } from './report';

// When each release stops getting security updates for free, as its vendor publishes it: for
// Ubuntu the end of standard support (Ubuntu Pro extends it), for Debian the end of LTS, for Red
// Hat Enterprise Linux and its rebuilds the end of maintenance support. Dates are the last day of
// the month the vendor names. Add a release here when it comes out. Old releases stay, so a
// server that still runs one fails the check instead of it not running.

const ubuntu: Record<string, string> = {
  '12.04': '2017-04-30',
  '14.04': '2019-04-30',
  '16.04': '2021-04-30',
  '16.10': '2017-07-31',
  '17.04': '2018-01-31',
  '17.10': '2018-07-31',
  '18.04': '2023-05-31',
  '18.10': '2019-07-31',
  '19.04': '2020-01-31',
  '19.10': '2020-07-31',
  '20.04': '2025-05-31',
  '20.10': '2021-07-31',
  '21.04': '2022-01-31',
  '21.10': '2022-07-31',
  '22.04': '2027-05-31',
  '22.10': '2023-07-31',
  '23.04': '2024-01-31',
  '23.10': '2024-07-31',
  '24.04': '2029-05-31',
  '24.10': '2025-07-31',
  '25.04': '2026-01-31',
  '25.10': '2026-07-31',
  '26.04': '2031-05-31',
};

const debian: Record<string, string> = {
  '6': '2016-02-29',
  '7': '2018-05-31',
  '8': '2020-06-30',
  '9': '2022-06-30',
  '10': '2024-06-30',
  '11': '2026-08-31',
  '12': '2028-06-30',
  '13': '2030-06-30',
};

const enterpriseLinux: Record<string, string> = {
  '5': '2017-03-31',
  '6': '2020-11-30',
  '7': '2024-06-30',
  '8': '2029-05-31',
  '9': '2032-05-31',
  '10': '2035-05-31',
};

const centos: Record<string, string> = {
  '5': '2017-03-31',
  '6': '2020-11-30',
  '7': '2024-06-30',
  '8': '2021-12-31',
};
const centosStream: Record<string, string> = { '8': '2024-05-31', '9': '2027-05-31' };
const amazonLinux: Record<string, string> = { '2': '2026-06-30', '2023': '2029-06-30' };
/** Amazon Linux 1 names its versions by year and month, such as 2018.03. */
const AMAZON_LINUX_1 = /^\d{4}\.\d{2}$/;
const amazonLinux1Ends = '2023-12-31';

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
      return amazonLinux[versionId] ?? (AMAZON_LINUX_1.test(versionId) ? amazonLinux1Ends : null);
    default:
      return null;
  }
}
