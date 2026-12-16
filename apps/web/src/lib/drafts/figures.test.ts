import { describe, expect, it } from 'vitest';
import { asOfTodayLines } from './figures';
import { emptyRecords, today } from './kinds/fixture';
import { defaultPeriod, periodFigures } from './period';
import type { DraftRecords, DraftScan } from './types';

const scan = (asset: string, overrides: Partial<DraftScan>): DraftScan => ({
  asset,
  source: 'server',
  failing: 0,
  notRun: 0,
  lastScanOn: '2026-12-15',
  ...overrides,
});

const lines = (language: 'en' | 'de', records: DraftRecords) =>
  asOfTodayLines(language, records, periodFigures(records, defaultPeriod(today), today));

describe('the scan figures', () => {
  const records = {
    ...emptyRecords(),
    scans: [
      scan('Web shop', { failing: 2 }),
      scan('Mail server', { notRun: 3 }),
      scan('New box', { lastScanOn: null }),
      scan('Old box', { lastScanOn: '2026-12-01' }),
    ],
  };

  it('never read as all passing when checks couldn’t run or scans are missing or old', () => {
    expect(lines('en', records)).toEqual(
      expect.arrayContaining([
        '- Failing checks in scans: 2 (server scan of Web shop: 2)',
        '- Checks in scans that couldn’t run: 3 (server scan of Mail server: 3)',
        '- Scans waiting for their first run: 1 (server scan of New box)',
        '- Overdue scans, the last one 3 or more days ago: 1 (server scan of Old box, last scan on 2026-12-01)',
      ]),
    );
    expect(lines('de', records)).toEqual(
      expect.arrayContaining([
        '- Prüfungen in Scans, die nicht laufen konnten: 3 (Server-Scan von Mail server: 3)',
        '- Scans, die auf ihren ersten Lauf warten: 1 (Server-Scan von New box)',
        '- Überfällige Scans, der letzte vor 3 oder mehr Tagen: 1 (Server-Scan von Old box, letzter Scan am 01.12.2026)',
      ]),
    );
  });

  it('tell an asset’s server scan from its repository scan', () => {
    const records = {
      ...emptyRecords(),
      scans: [scan('Web shop', { failing: 2 }), scan('Web shop', { source: 'repository', failing: 1 })],
    };
    expect(lines('en', records)).toContain(
      '- Failing checks in scans: 3 (server scan of Web shop: 2, repository scan of Web shop: 1)',
    );
  });

  it('say only the failing count when every scan is recent and every check ran', () => {
    const scanLines = lines('en', { ...emptyRecords(), scans: [scan('Web shop', {})] }).filter((line) =>
      /scan/i.test(line),
    );
    expect(scanLines).toEqual(['- Failing checks in scans: 0']);
  });

  it('say when nothing is scanned', () => {
    expect(lines('en', emptyRecords())).toContain('- Scans: no server or repository is scanned in Isolator');
  });
});
