import { STALE_SCAN_DAYS } from '@/lib/assets';
import type { SupplierReviewOutcome } from '@/lib/suppliers';
import { date } from './format';
import { IMPLEMENTATION_STATUSES, REVIEW_OUTCOMES, RISK_BANDS } from './options';
import { isOverdue, type PeriodFigures } from './period';
import { de } from './terms';
import type { DraftNonconformity, DraftRecords, DraftScan, DraftTask, Language } from './types';

// The figures of a period as the performance report and the management review write them: one
// line per figure, its count first, then what it counts. A figure with nothing to count says 0.

const wording = {
  en: {
    incidentsOccurred: 'Incidents that occurred',
    incidentsClosed: 'Incidents closed',
    nonconformitiesFound: 'Nonconformities found',
    nonconformitiesClosed: 'Nonconformities closed',
    tasksDone: 'Tasks done',
    supplierReviews: 'Supplier reviews held',
    riskAssessments: 'Risk assessments completed',
    evidenceExpired: 'Evidence that expired',
    quoted: (title: string) => `“${title}”`,
    on: (day: string) => `on ${day}`,
    risks: 'Open risks',
    risksBasis: 'Risks are counted by their rating after treatment, where they have one.',
    aboveThreshold: (threshold: number | undefined) =>
      threshold === undefined ? 'Risks above the acceptance threshold' : `Risks above the acceptance threshold of ${threshold}`,
    latestAssessment: 'Latest completed Risk assessment',
    assessment: (title: string, day: string, above: number) =>
      `“${title}”, completed on ${day}; above the acceptance threshold: ${above}`,
    none: 'none',
    inProgress: 'Risk assessment in progress',
    started: (title: string, day: string) => `“${title}”, started on ${day}`,
    tasksOverdue: 'Overdue Tasks',
    reviewsOverdue: 'Overdue Supplier reviews',
    due: (day: string) => `due ${day}`,
    applicable: 'Applicable controls',
    notApplicable: 'Controls not applicable',
    failing: 'Failing checks in scans',
    notRun: 'Checks in scans that couldn’t run',
    awaited: 'Scans waiting for their first run',
    // An asset can have both kinds, so each scan says which it is.
    scanOf: { server: (asset: string) => `server scan of ${asset}`, repository: (asset: string) => `repository scan of ${asset}` },
    scansOverdue: (days: number) => `Overdue scans, the last one ${days} or more days ago`,
    lastScan: (day: string) => `last scan on ${day}`,
    noScans: 'Scans: no server or repository is scanned in Isolator',
  },
  de: {
    incidentsOccurred: `Aufgetretene ${de.incidents}`,
    incidentsClosed: `Abgeschlossene ${de.incidents}`,
    nonconformitiesFound: `Festgestellte ${de.nonconformities}`,
    nonconformitiesClosed: `Abgeschlossene ${de.nonconformities}`,
    tasksDone: `Erledigte ${de.tasks}`,
    supplierReviews: `Durchgeführte ${de.supplierReviews}`,
    riskAssessments: `Abgeschlossene ${de.riskAssessments}`,
    evidenceExpired: `Abgelaufene ${de.evidence}`,
    quoted: (title: string) => `„${title}“`,
    on: (day: string) => `am ${day}`,
    risks: `Offene ${de.risks}`,
    risksBasis: `${de.risks} zählen mit ihrer ${de.rating} nach der ${de.treatment}, soweit eine vorliegt.`,
    aboveThreshold: (threshold: number | undefined) =>
      threshold === undefined
        ? `${de.risks} über der ${de.acceptanceThreshold}`
        : `${de.risks} über der ${de.acceptanceThreshold} von ${threshold}`,
    latestAssessment: `Zuletzt abgeschlossene ${de.riskAssessment}`,
    assessment: (title: string, day: string, above: number) =>
      `„${title}“, abgeschlossen am ${day}; über der ${de.acceptanceThreshold}: ${above}`,
    none: 'keine',
    inProgress: `Laufende ${de.riskAssessment}`,
    started: (title: string, day: string) => `„${title}“, begonnen am ${day}`,
    tasksOverdue: `Überfällige ${de.tasks}`,
    reviewsOverdue: `Überfällige ${de.supplierReviews}`,
    due: (day: string) => `fällig am ${day}`,
    applicable: `Anwendbare ${de.controls}`,
    notApplicable: `Nicht anwendbare ${de.controls}`,
    failing: 'Fehlgeschlagene Prüfungen in Scans',
    notRun: 'Prüfungen in Scans, die nicht laufen konnten',
    awaited: 'Scans, die auf ihren ersten Lauf warten',
    scanOf: { server: (asset: string) => `Server-Scan von ${asset}`, repository: (asset: string) => `Repository-Scan von ${asset}` },
    scansOverdue: (days: number) => `Überfällige Scans, der letzte vor ${days} oder mehr Tagen`,
    lastScan: (day: string) => `letzter Scan am ${day}`,
    noScans: 'Scans: In Isolator wird kein Server und kein Repository gescannt',
  },
};

type Words = (typeof wording)[Language];

/** "Incidents closed: 2 (INC-001, INC-002)", or "Incidents closed: 0": for short items, such as refs. */
function count(label: string, items: readonly string[], counted = items.length): string {
  return `- ${label}: ${counted}${items.length ? ` (${items.join(', ')})` : ''}`;
}

/** "Overdue Tasks: 2", then each item on its own line: for items too long to share one. */
function listed(label: string, items: readonly string[]): string[] {
  return [`- ${label}: ${items.length}`, ...items.map((item) => `  - ${item}`)];
}

/** What happened within the period. */
export function countedLines(language: Language, { counted }: PeriodFigures): string[] {
  const w = wording[language];
  const day = (iso: string) => date(language, iso);
  const outcomes = (Object.keys(REVIEW_OUTCOMES) as SupplierReviewOutcome[]).flatMap((outcome) => {
    const held = counted.supplierReviews.filter((review) => review.outcome === outcome).length;
    return held ? [`${REVIEW_OUTCOMES[outcome][language]}: ${held}`] : [];
  });
  return [
    count(w.incidentsOccurred, counted.incidentsOccurred.map((incident) => incident.ref)),
    count(w.incidentsClosed, counted.incidentsClosed.map((incident) => incident.ref)),
    count(w.nonconformitiesFound, counted.nonconformitiesFound.map((nonconformity) => nonconformity.ref)),
    count(w.nonconformitiesClosed, counted.nonconformitiesClosed.map((nonconformity) => nonconformity.ref)),
    count(w.tasksDone, [], counted.tasksDone.length),
    // By outcome, naming only the reviews that raised something.
    count(w.supplierReviews, outcomes, counted.supplierReviews.length),
    ...counted.supplierReviews
      .filter((review) => review.outcome !== 'no_concerns')
      .map(
        (review) =>
          `  - ${review.supplier} ${w.on(day(review.reviewedOn))}: ${REVIEW_OUTCOMES[review.outcome][language]}`,
      ),
    count(
      w.riskAssessments,
      counted.riskAssessmentsCompleted.map(
        (assessment) => `${w.quoted(assessment.title)} ${w.on(day(assessment.date))}`,
      ),
    ),
    ...listed(
      w.evidenceExpired,
      counted.evidenceExpired.map((item) => `${item.ref} ${item.title}, ${w.on(day(item.expiresOn!))}`),
    ),
  ];
}

/** How things stood on the drafting day, starting with how risks are counted. */
export function asOfTodayLines(language: Language, records: DraftRecords, { asOfToday }: PeriodFigures): string[] {
  const w = wording[language];
  const day = (iso: string) => date(language, iso);
  const bands = (Object.keys(asOfToday.risksByBand) as (keyof typeof asOfToday.risksByBand)[])
    .filter((band) => asOfToday.risksByBand[band] > 0)
    .map((band) => `${RISK_BANDS[band][language]}: ${asOfToday.risksByBand[band]}`);
  const byStatus = (Object.keys(asOfToday.controls.byStatus) as (keyof typeof asOfToday.controls.byStatus)[])
    .filter((status) => asOfToday.controls.byStatus[status] > 0)
    .map((status) => `${IMPLEMENTATION_STATUSES[status][language]}: ${asOfToday.controls.byStatus[status]}`);
  const latest = asOfToday.latestRiskAssessment;
  const inProgress = asOfToday.riskAssessmentInProgress;
  return [
    w.risksBasis,
    count(w.risks, bands, records.risks.length),
    count(w.aboveThreshold(records.riskCriteria?.acceptanceThreshold), asOfToday.risksAboveThreshold.map((risk) => risk.ref)),
    `- ${w.latestAssessment}: ${latest ? w.assessment(latest.title, day(latest.date), latest.aboveThreshold) : w.none}`,
    ...(inProgress ? [`- ${w.inProgress}: ${w.started(inProgress.title, day(inProgress.date))}`] : []),
    ...listed(
      w.tasksOverdue,
      asOfToday.tasksOverdue.map((task) => `${task.title}, ${w.due(day(task.dueOn!))}`),
    ),
    ...listed(
      w.reviewsOverdue,
      asOfToday.supplierReviewsOverdue.map((supplier) => `${supplier.name}, ${w.due(day(supplier.nextReviewOn))}`),
    ),
    count(w.applicable, byStatus, asOfToday.controls.applicable),
    count(w.notApplicable, [], asOfToday.controls.notApplicable),
    ...(asOfToday.scans.length ? scanLines(w, day, asOfToday) : [`- ${w.noScans}`]),
  ];
}

/**
 * Failing checks, and then whatever keeps a scan from showing all is well: checks that couldn't
 * run, a first scan still awaited, a last scan too old. None of these counts as passing.
 */
function scanLines(w: Words, day: (iso: string) => string, asOfToday: PeriodFigures['asOfToday']): string[] {
  const name = (scan: DraftScan) => w.scanOf[scan.source](scan.asset);
  const label = (scan: DraftScan, value: number) => `${name(scan)}: ${value}`;
  return [
    count(
      w.failing,
      asOfToday.scans.filter((scan) => scan.failing > 0).map((scan) => label(scan, scan.failing)),
      asOfToday.failingChecks,
    ),
    ...(asOfToday.scansNotRun.length
      ? [
          count(
            w.notRun,
            asOfToday.scansNotRun.map((scan) => label(scan, scan.notRun)),
            asOfToday.scansNotRun.reduce((sum, scan) => sum + scan.notRun, 0),
          ),
        ]
      : []),
    ...(asOfToday.scansAwaited.length ? [count(w.awaited, asOfToday.scansAwaited.map(name))] : []),
    ...(asOfToday.scansOverdue.length
      ? [
          count(
            w.scansOverdue(STALE_SCAN_DAYS),
            asOfToday.scansOverdue.map((scan) => `${name(scan)}, ${w.lastScan(day(scan.lastScanOn!))}`),
          ),
        ]
      : []),
  ];
}

const states = {
  en: {
    done: 'done',
    doneOn: (day: string) => `done on ${day}`,
    open: 'open',
    overdue: 'overdue',
    due: (day: string) => `due ${day}`,
    proposed: 'proposed, not yet agreed',
    cancelled: 'cancelled',
    nonconformityOpen: 'open',
    nonconformityClosed: (day: string) => `closed on ${day}`,
  },
  de: {
    done: 'erledigt',
    doneOn: (day: string) => `erledigt am ${day}`,
    open: 'offen',
    overdue: 'überfällig',
    due: (day: string) => `fällig am ${day}`,
    proposed: 'vorgeschlagen, noch nicht vereinbart',
    cancelled: 'abgebrochen',
    nonconformityOpen: 'offen',
    nonconformityClosed: (day: string) => `abgeschlossen am ${day}`,
  },
};

/** Where a Task stands: "open, Ben Krause, due 2027-01-15", "done on 2026-11-10". */
export function taskState(language: Language, records: DraftRecords, task: DraftTask, today: string): string {
  const s = states[language];
  const day = (iso: string) => date(language, iso);
  switch (task.state) {
    case 'done':
      return task.doneOn ? s.doneOn(day(task.doneOn)) : s.done;
    case 'open': {
      const owner = records.members.find((member) => member.id === task.ownerId)?.name;
      return [isOverdue(task, today) ? s.overdue : s.open, owner, task.dueOn && s.due(day(task.dueOn))].filter(Boolean).join(', ');
    }
    case 'proposed':
      return s.proposed;
    case 'cancelled':
      return s.cancelled;
  }
}

/** "NC-001 Backups not tested: open", then its Tasks, except cancelled ones, one per line. */
export function nonconformityLines(
  language: Language,
  records: DraftRecords,
  nonconformity: DraftNonconformity,
  today: string,
): string[] {
  const s = states[language];
  const state = nonconformity.closedOn
    ? s.nonconformityClosed(date(language, nonconformity.closedOn))
    : s.nonconformityOpen;
  return [
    `- ${nonconformity.ref} ${nonconformity.title}: ${state}`,
    ...records.tasks
      .filter(
        (task) =>
          task.state !== 'cancelled' &&
          task.belongsTo?.kind === 'nonconformity' &&
          task.belongsTo.ref === nonconformity.ref,
      )
      .map((task) => `  - ${task.title}: ${taskState(language, records, task, today)}`),
  ];
}
