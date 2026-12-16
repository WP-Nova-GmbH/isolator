import { describe, expect, it } from 'vitest';
import { asOfTodayLines } from './figures';
import { today } from './kinds/fixture';
import { defaultPeriod, periodFigures } from './period';
import { emptyRecords } from './records';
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
        '- Failing checks in scans: 2 (Web shop: 2)',
        '- Checks in scans that couldn’t run: 3 (Mail server: 3)',
        '- Scanned assets with no scan yet: 1 (New box)',
        '- Scans older than 3 days: 1 (Old box, last scan on 2026-12-01)',
      ]),
    );
    expect(lines('de', records)).toEqual(
      expect.arrayContaining([
        '- Prüfungen in Scans, die nicht laufen konnten: 3 (Mail server: 3)',
        '- Gescannte Assets noch ohne Scan: 1 (New box)',
        '- Scans, die älter als 3 Tage sind: 1 (Old box, letzter Scan am 01.12.2026)',
      ]),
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
