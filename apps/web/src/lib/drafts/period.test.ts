import { describe, expect, it } from 'vitest';
import { emptyRecords, records, today } from './kinds/fixture';
import { defaultPeriod, inPeriod, isOverdue, periodFigures, periodOf } from './period';
import type { DraftScan, DraftTask } from './types';

describe('the default period', () => {
  it('runs from the day after the same day a year ago through today', () => {
    expect(defaultPeriod('2026-12-16')).toEqual({ from: '2025-12-17', to: '2026-12-16' });
    expect(defaultPeriod('2027-01-31')).toEqual({ from: '2026-02-01', to: '2027-01-31' });
    expect(defaultPeriod('2026-12-31')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });

  it('starts the day after the period drafted a year earlier ended, so no day is counted twice', () => {
    expect(defaultPeriod('2026-12-16').from).toBe('2025-12-17');
    expect(defaultPeriod('2025-12-16').to).toBe('2025-12-16');
  });

  it('starts on 1 March when today is 29 February, and on 29 February the year after a leap year', () => {
    expect(defaultPeriod('2028-02-29')).toEqual({ from: '2027-03-01', to: '2028-02-29' });
    expect(defaultPeriod('2028-02-28')).toEqual({ from: '2027-03-01', to: '2028-02-28' });
    expect(defaultPeriod('2029-02-28')).toEqual({ from: '2028-02-29', to: '2029-02-28' });
  });
});

describe('the period the answers give', () => {
  it('is the period from `from` to `to`, both trimmed, a single day included', () => {
    expect(periodOf({ from: ' 2026-01-01 ', to: '2026-06-30' })).toEqual({ from: '2026-01-01', to: '2026-06-30' });
    expect(periodOf({ from: '2026-01-01', to: '2026-01-01' })).toEqual({ from: '2026-01-01', to: '2026-01-01' });
  });

  it('is none while an end is missing, or when it ends before it starts', () => {
    expect(periodOf({ from: '2026-01-01', to: '' })).toBeUndefined();
    expect(periodOf({ to: '2026-06-30' })).toBeUndefined();
    expect(periodOf({ from: '2026-06-30', to: '2026-01-01' })).toBeUndefined();
  });
});

describe('a date in a period', () => {
  const period = { from: '2026-01-01', to: '2026-06-30' };

  it('counts the first and the last day, and not the days around them', () => {
    expect(inPeriod('2026-01-01', period)).toBe(true);
    expect(inPeriod('2026-06-30', period)).toBe(true);
    expect(inPeriod('2025-12-31', period)).toBe(false);
    expect(inPeriod('2026-07-01', period)).toBe(false);
  });

  it('is never in a period that ends before it starts, and never without a date', () => {
    expect(inPeriod('2026-03-01', { from: '2026-06-30', to: '2026-01-01' })).toBe(false);
    expect(inPeriod(null, period)).toBe(false);
  });
});

describe('the figures of a period', () => {
  const figures = periodFigures(records, defaultPeriod(today), today);
  const refs = (items: readonly { ref: string }[]) => items.map((item) => item.ref);
  const titles = (items: readonly { title: string }[]) => items.map((item) => item.title);

  it('counts what happened within the period', () => {
    const { counted } = figures;
    expect(refs(counted.incidentsOccurred)).toEqual(['INC-001', 'INC-002']);
    expect(refs(counted.incidentsClosed)).toEqual(['INC-002']);
    // NC-002 was found before the period started.
    expect(refs(counted.nonconformitiesFound)).toEqual(['NC-001']);
    expect(refs(counted.nonconformitiesClosed)).toEqual(['NC-002']);
    expect(titles(counted.tasksDone)).toEqual(['Put up a visitor log', 'Write a backup test plan']);
    expect(counted.supplierReviews.map(({ supplier, reviewedOn }) => [supplier, reviewedOn])).toEqual([
      ['Personio', '2026-06-01'],
      ['AWS', '2026-09-15'],
    ]);
    expect(titles(counted.riskAssessmentsCompleted)).toEqual(['Risk assessment 2026']);
    expect(titles(counted.evidenceExpired)).toEqual(['Backup report']);
  });

  it('takes the rest as it stands today', () => {
    const { asOfToday } = figures;
    // R-01 and R-03 by their rating after treatment, R-02 unrated after treatment.
    expect(asOfToday.risksByBand).toEqual({ low: 0, medium: 2, high: 1, critical: 0 });
    expect(refs(asOfToday.risksAboveThreshold)).toEqual(['R-02', 'R-03']);
    expect(titles(asOfToday.tasksOverdue)).toEqual(['Encrypt the laptops']);
    expect(asOfToday.supplierReviewsOverdue.map(({ name, nextReviewOn }) => [name, nextReviewOn])).toEqual([
      ['Personio', '2026-12-01'],
    ]);
    expect(asOfToday.controls).toEqual({
      applicable: 1,
      notApplicable: 1,
      byStatus: { not_started: 0, planned: 0, partial: 0, implemented: 1 },
    });
    expect(asOfToday.failingChecks).toBe(2);
    expect(asOfToday.scans).toEqual([{ asset: 'Web shop', source: 'server', failing: 2, notRun: 0, lastScanOn: '2026-12-15' }]);
    expect([asOfToday.scansNotRun, asOfToday.scansAwaited, asOfToday.scansOverdue]).toEqual([[], [], []]);
    expect(asOfToday.latestRiskAssessment).toEqual({
      title: 'Risk assessment 2026',
      date: '2026-03-01',
      completed: true,
      aboveThreshold: 2,
    });
    expect(asOfToday.riskAssessmentInProgress).toBeNull();
  });

  it('counts a Task or Supplier review due today as not yet overdue, and Evidence expiring today as not yet expired', () => {
    const { asOfToday, counted } = periodFigures(
      {
        ...records,
        tasks: [{ ...records.tasks[1], dueOn: today }],
        evidence: [{ ref: 'A.8.13', title: 'Backup report', expiresOn: today }],
      },
      defaultPeriod(today),
      today,
    );
    expect(asOfToday.tasksOverdue).toEqual([]);
    expect(counted.evidenceExpired).toEqual([]);
    const dueToday = periodFigures(
      { ...records, suppliers: [{ ...records.suppliers[0], nextReviewOn: today }] },
      defaultPeriod(today),
      today,
    );
    expect(dueToday.asOfToday.supplierReviewsOverdue).toEqual([]);
  });

  it('counts Evidence only once it has expired, even in a period that runs past today', () => {
    const { counted } = periodFigures(
      { ...records, evidence: [{ ref: 'A.5.15', title: 'Access review', expiresOn: '2027-02-01' }] },
      { from: '2027-01-01', to: '2027-03-31' },
      today,
    );
    expect(counted.evidenceExpired).toEqual([]);
  });

  it('names a Risk assessment still in progress, with the day it started', () => {
    const inProgress = { title: 'Risk assessment 2027', date: '2026-12-01', completed: false, risks: 3, aboveThreshold: 2 };
    const { asOfToday } = periodFigures(
      { ...records, riskAssessments: [...records.riskAssessments, inProgress] },
      defaultPeriod(today),
      today,
    );
    expect(asOfToday.riskAssessmentInProgress).toEqual(inProgress);
    expect(asOfToday.latestRiskAssessment?.title).toBe('Risk assessment 2026');
  });

  it('counts nothing in a period in which nothing happened, and still says how things stand', () => {
    const { counted, asOfToday } = periodFigures(records, { from: '2024-01-01', to: '2024-12-31' }, today);
    expect(Object.values(counted).every((items) => items.length === 0)).toBe(true);
    expect(refs(asOfToday.risksAboveThreshold)).toEqual(['R-02', 'R-03']);
  });

  it('has nothing to count for a new Organization', () => {
    const { counted, asOfToday } = periodFigures(emptyRecords('Acme GmbH'), defaultPeriod(today), today);
    expect(Object.values(counted).every((items) => items.length === 0)).toBe(true);
    expect(asOfToday.risksByBand).toEqual({ low: 0, medium: 0, high: 0, critical: 0 });
    expect(asOfToday.latestRiskAssessment).toBeNull();
    expect(asOfToday.failingChecks).toBe(0);
  });
});

describe('scans that don’t show all is well', () => {
  const scan = (asset: string, overrides: Partial<DraftScan>): DraftScan => ({
    asset, source: 'server', failing: 0, notRun: 0, lastScanOn: '2026-12-15', ...overrides,
  });
  const scans = [
    scan('Passes', {}),
    scan('Not run', { notRun: 3 }),
    scan('Awaited', { lastScanOn: null }),
    scan('Two days old', { lastScanOn: '2026-12-14' }),
    scan('Three days old', { lastScanOn: '2026-12-13' }),
  ];
  const { asOfToday } = periodFigures({ ...emptyRecords(), scans }, defaultPeriod(today), today);

  it('are those with checks that couldn’t run, a first scan awaited, or a last scan three days old or more', () => {
    expect(asOfToday.failingChecks).toBe(0);
    expect(asOfToday.scansNotRun.map(({ asset }) => asset)).toEqual(['Not run']);
    expect(asOfToday.scansAwaited.map(({ asset }) => asset)).toEqual(['Awaited']);
    // Like the asset page, which calls a scan overdue after 72 hours.
    expect(asOfToday.scansOverdue.map(({ asset }) => asset)).toEqual(['Three days old']);
  });
});

describe('an overdue Task', () => {
  const task = (state: DraftTask['state'], dueOn: string | null): DraftTask => ({
    title: 'T', ownerId: 'm1', dueOn, state, doneOn: null, belongsTo: null,
  });

  it('is open with a due date before today, never one due today, proposed or cancelled', () => {
    expect(isOverdue(task('open', '2026-12-15'), today)).toBe(true);
    expect(isOverdue(task('open', today), today)).toBe(false);
    expect(isOverdue(task('open', null), today)).toBe(false);
    expect(isOverdue(task('proposed', '2026-01-01'), today)).toBe(false);
    expect(isOverdue(task('cancelled', '2026-01-01'), today)).toBe(false);
  });
});
