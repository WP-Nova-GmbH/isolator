import type { RiskBand } from '@/components/risk-score';
import { STALE_SCAN_DAYS } from '@/lib/assets';
import type { ImplementationStatus } from '@/lib/soa';
import { text } from './answers';
import type {
  Answers,
  DraftEvidence,
  DraftIncident,
  DraftNonconformity,
  DraftRecords,
  DraftRisk,
  DraftRiskAssessment,
  DraftScan,
  DraftSupplier,
  DraftSupplierReview,
  DraftTask,
} from './types';

// What the performance report and the management review count for a period, and what they take
// as it stands on the drafting day. Counted figures only cover what Isolator dates; the rest has
// no history, so it is read as of today and the draft says so.

/** Both ends included, as yyyy-mm-dd. */
export interface Period {
  from: string;
  to: string;
}

/**
 * The 12 months up to today: from the day after the same day a year ago, so a report drafted a year
 * earlier ends the day before this one starts. For 29 February that is 1 March.
 */
export function defaultPeriod(today: string): Period {
  const [year, month, day] = today.split('-');
  const lastYear = String(Number(year) - 1).padStart(4, '0');
  const yearAgo = `${lastYear}-${month}-${month === '02' && day === '29' ? '28' : day}`;
  return { from: addDays(yearAgo, 1), to: today };
}

/** The period the `from` and `to` answers give, once both are and it doesn't end before it starts. */
export function periodOf(answers: Answers): Period | undefined {
  const from = text(answers, 'from');
  const to = text(answers, 'to');
  return from && to && from <= to ? { from, to } : undefined;
}

export function inPeriod(date: string | null, { from, to }: Period): boolean {
  return date !== null && from <= date && date <= to;
}

/** Open past its due date, as the Tasks page says: a proposed or cancelled Task never is. */
export function isOverdue(task: DraftTask, today: string): boolean {
  return task.state === 'open' && task.dueOn !== null && task.dueOn < today;
}

/** The yyyy-mm-dd day a number of days after another, or before it, counted in UTC like every day here. */
function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export interface PeriodFigures {
  /** What happened within the period. */
  counted: {
    incidentsOccurred: DraftIncident[];
    incidentsClosed: DraftIncident[];
    nonconformitiesFound: DraftNonconformity[];
    nonconformitiesClosed: DraftNonconformity[];
    tasksDone: DraftTask[];
    supplierReviews: DraftSupplierReview[];
    riskAssessmentsCompleted: DraftRiskAssessment[];
    /** Expired within the period, and before today. */
    evidenceExpired: DraftEvidence[];
  };
  /** How things stand on the drafting day. */
  asOfToday: {
    /** Open risks by the rating that stands: after treatment where rated. */
    risksByBand: Record<RiskBand, number>;
    risksAboveThreshold: DraftRisk[];
    /** Open past their due date. */
    tasksOverdue: DraftTask[];
    /** Active Suppliers past their next review date. */
    supplierReviewsOverdue: DraftSupplier[];
    /** Applicable controls by implementation status. */
    controls: { applicable: number; notApplicable: number; byStatus: Record<ImplementationStatus, number> };
    /** Servers and repositories still scanned. */
    scans: DraftScan[];
    failingChecks: number;
    /** Scans with checks that couldn't run. */
    scansNotRun: DraftScan[];
    /** Scanned, but no scan has arrived yet. */
    scansAwaited: DraftScan[];
    /** The last scan is older than the asset pages allow, so its results may be out of date. */
    scansOverdue: DraftScan[];
    latestRiskAssessment: DraftRiskAssessment | null;
    /** Its date is the day it started. */
    riskAssessmentInProgress: DraftRiskAssessment | null;
  };
}

const BANDS: readonly RiskBand[] = ['low', 'medium', 'high', 'critical'];
const STATUSES: readonly ImplementationStatus[] = ['not_started', 'planned', 'partial', 'implemented'];

export function periodFigures(records: DraftRecords, period: Period, today: string): PeriodFigures {
  const within = (date: string | null) => inPeriod(date, period);
  const applicable = records.soa.filter((entry) => entry.applicable);
  const completed = records.riskAssessments.filter((assessment) => assessment.completed);
  return {
    counted: {
      incidentsOccurred: records.incidents.filter((incident) => within(incident.occurredOn)),
      incidentsClosed: records.incidents.filter((incident) => within(incident.closedOn)),
      nonconformitiesFound: records.nonconformities.filter((nonconformity) => within(nonconformity.foundOn)),
      nonconformitiesClosed: records.nonconformities.filter((nonconformity) => within(nonconformity.closedOn)),
      tasksDone: records.tasks.filter((task) => task.state === 'done' && within(task.doneOn)),
      supplierReviews: records.supplierReviews.filter((review) => within(review.reviewedOn)),
      riskAssessmentsCompleted: completed.filter((assessment) => within(assessment.date)),
      evidenceExpired: records.evidence.filter(
        (item) => item.expiresOn !== null && item.expiresOn < today && within(item.expiresOn),
      ),
    },
    asOfToday: {
      risksByBand: Object.fromEntries(
        BANDS.map((band) => [band, records.risks.filter((risk) => (risk.residualBand ?? risk.band) === band).length]),
      ) as Record<RiskBand, number>,
      risksAboveThreshold: records.risks.filter((risk) => risk.aboveThreshold),
      tasksOverdue: records.tasks.filter((task) => isOverdue(task, today)),
      supplierReviewsOverdue: records.suppliers.filter((supplier) => supplier.nextReviewOn < today),
      controls: {
        applicable: applicable.length,
        notApplicable: records.soa.length - applicable.length,
        byStatus: Object.fromEntries(
          STATUSES.map((status) => [status, applicable.filter((entry) => entry.status === status).length]),
        ) as Record<ImplementationStatus, number>,
      },
      scans: [...records.scans],
      failingChecks: records.scans.reduce((sum, scan) => sum + scan.failing, 0),
      scansNotRun: records.scans.filter((scan) => scan.notRun > 0),
      scansAwaited: records.scans.filter((scan) => scan.lastScanOn === null),
      // The asset page counts 72 hours from the scan's time. By day, a scan as old as that is
      // overdue: at most a day early, never late, so the draft never reads as all well first.
      scansOverdue: records.scans.filter(
        (scan) => scan.lastScanOn !== null && scan.lastScanOn <= addDays(today, -STALE_SCAN_DAYS),
      ),
      latestRiskAssessment: completed.at(-1) ?? null,
      riskAssessmentInProgress: records.riskAssessments.filter((assessment) => !assessment.completed).at(-1) ?? null,
    },
  };
}
