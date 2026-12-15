import {
  DOCUMENT_KIND_CATEGORIES,
  type DocumentKind,
  type DocumentKindCategory,
} from '@isolator/document-kinds';
import type { State } from '@/components/state-badge';
import { api } from '@/lib/api';
import type { IsmsDocument } from '@/lib/documents';
import type { Nonconformity } from '@/lib/nonconformities';
import type { ApiTask, Risk, RiskAssessmentList, RiskCriteria } from '@/lib/risks';
import type { SoaEntry } from '@/lib/soa';

// The Readiness checklist: what clauses 4–10 of ISO/IEC 27001:2022, as amended in 2024, and
// Annex A need for the certificate, read from the Organization's own records. The Overview and
// the Audit file both work from here. Refs and clause titles are © ISO/IEC, see NOTICE; the item
// titles are our own wording.
//
// A state is a formal indicator only. Done means the record Isolator looks for is there, never
// that its content meets the standard.

export type ReadinessState = State<'readiness'>;

/**
 * How far the standard asks for a requirement to be documented. It classifies the documentation,
 * never the requirement: every requirement in clauses 4–10 applies.
 *
 * - required: the standard asks for documented information.
 * - conditional: documented where a situation calls for it, or as far as the ISMS needs it to work.
 * - optional: no document of its own is asked for. A record in Isolator can still show it.
 */
export type DocumentationRequirement = 'required' | 'conditional' | 'optional';

export const documentationLabels: Record<DocumentationRequirement, string> = {
  required: 'Required',
  conditional: 'Conditional',
  optional: 'Optional',
};

export interface ReadinessLink {
  label: string;
  to: string;
}

export interface ReadinessItem {
  /** Unique on the checklist and stable: a Document kind's id, or a name of its own. */
  id: string;
  ref: string;
  title: string;
  /** Null for the Annex A themes: the SoA decides each control on its own. */
  documentation: DocumentationRequirement | null;
  /** The Document kind that holds it, when it is a Document. */
  kind: DocumentKind | null;
  /** Where to work on it. Empty when nothing in Isolator holds it, so a Member reviews it. */
  where: ReadinessLink[];
  state: ReadinessState;
}

export interface ReadinessGroup {
  title: string;
  items: ReadinessItem[];
}

export async function readinessData() {
  const [risks, { assessments }, criteria, soa, documents, nonconformities, tasks] =
    await Promise.all([
      api<Risk[]>('/risks'),
      api<RiskAssessmentList>('/risk-assessments'),
      api<RiskCriteria>('/risk-criteria'),
      api<SoaEntry[]>('/soa'),
      api<IsmsDocument[]>('/documents'),
      api<Nonconformity[]>('/nonconformities'),
      api<ApiTask[]>('/tasks'),
    ]);
  return { risks, assessments, criteria, soa, documents, nonconformities, tasks };
}

export type ReadinessData = Awaited<ReturnType<typeof readinessData>>;

const links = {
  documents: { label: 'Documents', to: '/documents' },
  criteria: { label: 'Risk criteria', to: '/risks/criteria' },
  assessments: { label: 'Risk assessments', to: '/risks/assessments' },
  risks: { label: 'Risks', to: '/risks' },
  tasks: { label: 'Tasks', to: '/tasks' },
  soa: { label: 'SoA', to: '/soa' },
  nonconformities: { label: 'Nonconformities', to: '/nonconformities' },
} satisfies Record<string, ReadinessLink>;

/** The Documents list filtered to one kind. Its New Document button starts one of that kind. */
function kindLink(kind: DocumentKind): ReadinessLink {
  return { label: 'Documents', to: `/documents?tab=${kind}` };
}

/**
 * Done once a Document of exactly this kind has a confirmed version, Drafted while there is only a
 * draft, null without one. A newer draft leaves the confirmed version in force, and a withdrawn
 * Document never counts.
 */
function documentProgress(
  documents: IsmsDocument[],
  kind: DocumentKind,
): 'Done' | 'Drafted' | null {
  const ofKind = documents.filter((document) => document.kind === kind && !document.withdrawnAt);
  if (ofKind.some((document) => document.versionInForce !== null)) return 'Done';
  return ofKind.length > 0 ? 'Drafted' : null;
}

/**
 * A Document the standard asks for. Only its own kind counts: a generic policy never stands in for
 * the information security policy. `coveredBy` is a kind that often holds it as well, such as one
 * methodology for assessing and treating risks. While only that one is in force, a Member checks it
 * instead of writing a second Document.
 */
function requiredDocument(
  documents: IsmsDocument[],
  ref: string,
  title: string,
  kind: DocumentKind,
  coveredBy?: DocumentKind,
): ReadinessItem {
  const own = documentProgress(documents, kind);
  const covered = coveredBy && documentProgress(documents, coveredBy) === 'Done';
  return {
    id: kind,
    ref,
    title,
    documentation: 'required',
    kind,
    where: [kindLink(kind)],
    state: own ?? (covered ? 'Review needed' : 'Missing'),
  };
}

/**
 * A requirement the standard doesn't ask a Document for. Without one Isolator can't tell whether it
 * is met, so it asks for a review: it is never Missing.
 */
function optionalDocument(
  documents: IsmsDocument[],
  ref: string,
  title: string,
  kind: DocumentKind,
): ReadinessItem {
  return {
    id: kind,
    ref,
    title,
    documentation: 'optional',
    kind,
    where: [kindLink(kind)],
    state: documentProgress(documents, kind) ?? 'Review needed',
  };
}

/**
 * 4.2 asks for no Document, but A.5.31 asks for these requirements to be documented. So the
 * Document is needed while the SoA includes A.5.31, and optional once it excludes it. Without an
 * entry for A.5.31 Isolator can't tell, so a Member reviews it.
 */
function legalRequirementsItem(documents: IsmsDocument[], soa: SoaEntry[]): ReadinessItem {
  const kind = 'legal_requirements';
  const control = soa.find((entry) => entry.ref === 'A.5.31');
  const progress = documentProgress(documents, kind);
  return {
    id: kind,
    ref: '4.2',
    title: 'Legal and regulatory requirements',
    documentation: 'conditional',
    kind,
    where: [kindLink(kind)],
    state: progress ?? (control?.applicable ? 'Missing' : 'Review needed'),
  };
}

/** Criteria saved in Isolator, or written into the risk assessment methodology. Never both. */
function criteriaState(criteria: RiskCriteria, documents: IsmsDocument[]): ReadinessState {
  if (criteria.saved) return 'Done';
  const methodology = documentProgress(documents, 'risk_assessment_methodology');
  // The methodology may define them. Only a Member can tell, and whether the risk register,
  // which uses Isolator's criteria, follows it.
  if (methodology === 'Done') return 'Review needed';
  return methodology ?? 'Missing';
}

/** Every risk's rating and treatment confirmed: the plan stands. */
function treatmentPlanState(risks: Risk[]): ReadinessState {
  if (risks.length === 0) return 'Missing';
  return risks.every((risk) => risk.confirmation) ? 'Done' : 'Drafted';
}

const unfinished = new Set<ApiTask['state']>(['Proposed', 'Open', 'Overdue']);

/** The plan carried out: no Task on an open risk is still to do. */
function treatmentResultsState(risks: Risk[], tasks: ApiTask[]): ReadinessState {
  if (risks.length === 0) return 'Missing';
  const open = new Set(risks.map((risk) => risk.ref));
  const working = tasks.some(
    (task) =>
      task.belongsTo?.kind === 'risk' && open.has(task.belongsTo.ref) && unfinished.has(task.state),
  );
  return risks.every((risk) => risk.confirmation) && !working ? 'Done' : 'Drafted';
}

function assessmentsState(assessments: ReadinessData['assessments']): ReadinessState {
  if (assessments.some((assessment) => assessment.completed)) return 'Done';
  return assessments.length > 0 ? 'Drafted' : 'Missing';
}

/** Only needed once something went wrong, so an empty register is never Missing. */
function nonconformitiesState(items: Nonconformity[], documents: IsmsDocument[]): ReadinessState {
  if (items.some((item) => !item.closedAt)) return 'Drafted';
  if (items.length > 0) return 'Done';
  // An empty register only says something once an internal audit has looked.
  return documentProgress(documents, 'internal_audit_report') === 'Done' ? 'Done' : 'Review needed';
}

/**
 * 7.5.1 rolls up the Documents the other clauses ask for. A Document only a review can settle
 * keeps it from Done.
 */
function rollUp(states: ReadinessState[]): ReadinessState {
  if (states.every((state) => state === 'Done')) return 'Done';
  if (states.every((state) => state === 'Missing')) return 'Missing';
  if (states.some((state) => state === 'Missing' || state === 'Drafted')) return 'Drafted';
  return 'Review needed';
}

function controlsState(entries: SoaEntry[]): ReadinessState {
  const confirmed = entries.filter((entry) => entry.confirmation).length;
  if (entries.length > 0 && confirmed === entries.length) return 'Done';
  return confirmed > 0 || entries.some((entry) => entry.justification) ? 'Drafted' : 'Missing';
}

function themeItem(
  soa: SoaEntry[],
  ref: string,
  name: string,
  theme: SoaEntry['theme'],
): ReadinessItem {
  const entries = soa.filter((entry) => entry.theme === theme);
  const confirmed = entries.filter((entry) => entry.confirmation).length;
  return {
    id: `annex-${theme}`,
    ref,
    title: `${name}: ${confirmed} of ${entries.length} confirmed`,
    documentation: null,
    kind: null,
    where: [{ label: 'SoA', to: `/soa?tab=${theme}` }],
    state: controlsState(entries),
  };
}

/** "4 Context of the organization", as the Document kind picker heads its groups. */
function clauseTitle(category: DocumentKindCategory) {
  const entry = DOCUMENT_KIND_CATEGORIES.find((candidate) => candidate.id === category);
  return entry?.ref ? `${entry.ref} ${entry.label}` : category;
}

/** Everything the certificate needs, read from the records themselves. */
export function readinessGroups(data: ReadinessData): ReadinessGroup[] {
  const { risks, assessments, criteria, soa, documents, nonconformities, tasks } = data;
  const required = (ref: string, title: string, kind: DocumentKind, coveredBy?: DocumentKind) =>
    requiredDocument(documents, ref, title, kind, coveredBy);
  const optional = (ref: string, title: string, kind: DocumentKind) =>
    optionalDocument(documents, ref, title, kind);

  // The Documents clauses 4–10 ask for by name. 7.5.1 is done once they all are.
  const asked = {
    scope: required('4.3', 'ISMS scope', 'scope'),
    policy: required('5.2', 'Information security policy', 'information_security_policy'),
    assessmentMethodology: required(
      '6.1.2',
      'Risk assessment methodology',
      'risk_assessment_methodology',
    ),
    treatmentMethodology: required(
      '6.1.3',
      'Risk treatment methodology',
      'risk_treatment_methodology',
      'risk_assessment_methodology',
    ),
    objectives: required('6.2', 'Information security objectives', 'objectives'),
    competence: required('7.2', 'Competence records', 'competence'),
    performance: required('9.1', 'Performance evaluation results', 'performance_report'),
    // Both under 9.2.2, which asks for evidence of the audit results and of the programme being
    // carried out; 9.2.1 asks for none. The reports can be that evidence for the programme too.
    auditReport: required('9.2.2', 'Internal audit report', 'internal_audit_report'),
    auditProgramme: required(
      '9.2.2',
      'Internal audit programme and implementation',
      'audit_programme',
      'internal_audit_report',
    ),
    // Covers 9.3.1 to 9.3.3.
    managementReview: required('9.3', 'Management review', 'management_review'),
  };

  return [
    {
      // 4.1 and 4.2 include whether climate change is a relevant issue (Amendment 1:2024).
      title: clauseTitle('context'),
      items: [
        optional('4.1', 'Organization context', 'organization_context'),
        optional('4.2', 'Interested parties and their requirements', 'interested_parties'),
        legalRequirementsItem(documents, soa),
        asked.scope,
        optional('4.4', 'ISMS processes', 'process_overview'),
      ],
    },
    {
      title: clauseTitle('leadership'),
      items: [
        {
          id: 'leadership',
          ref: '5.1',
          title: 'Leadership and commitment',
          documentation: 'optional',
          kind: null,
          where: [],
          state: 'Review needed',
        },
        asked.policy,
        optional('5.3', 'Roles and responsibilities', 'roles'),
      ],
    },
    {
      title: clauseTitle('planning'),
      items: [
        optional('6.1.1', 'Risks and opportunities', 'risks_and_opportunities'),
        {
          id: 'risk-criteria',
          ref: '6.1.2',
          title: 'Risk criteria',
          documentation: 'required',
          kind: null,
          where: [links.criteria],
          state: criteriaState(criteria, documents),
        },
        asked.assessmentMethodology,
        asked.treatmentMethodology,
        {
          id: 'risk-treatment-plan',
          ref: '6.1.3',
          title: 'Risk treatment plan',
          documentation: 'required',
          kind: null,
          where: [links.risks, links.tasks],
          state: treatmentPlanState(risks),
        },
        {
          id: 'statement-of-applicability',
          ref: '6.1.3',
          title: 'Statement of Applicability',
          documentation: 'required',
          kind: null,
          where: [links.soa],
          state: controlsState(soa),
        },
        asked.objectives,
        optional('6.3', 'Planning of changes', 'change_plan'),
      ],
    },
    {
      title: clauseTitle('support'),
      items: [
        optional('7.1', 'Resources', 'resource_plan'),
        asked.competence,
        optional('7.3', 'Awareness', 'awareness'),
        optional('7.4', 'Communication', 'communication_plan'),
        {
          id: 'isms-documentation',
          ref: '7.5.1',
          title: 'ISMS documentation',
          documentation: 'required',
          kind: null,
          where: [links.documents],
          state: rollUp(Object.values(asked).map((item) => item.state)),
        },
        {
          // Confirming each version is the approval; whether the rest is in hand is a judgement.
          id: 'document-creation',
          ref: '7.5.2',
          title: 'Document creation and updating',
          documentation: 'optional',
          kind: null,
          where: [links.documents],
          state: 'Review needed',
        },
        // Isolator keeping versions isn't enough on its own: Done needs the procedure.
        optional('7.5.3', 'Document control', 'document_control'),
      ],
    },
    {
      title: clauseTitle('operation'),
      items: [
        {
          id: 'operational-control',
          ref: '8.1',
          title: 'Operational planning and control',
          documentation: 'conditional',
          kind: null,
          where: [links.documents, links.tasks],
          state: 'Review needed',
        },
        {
          id: 'risk-assessment-results',
          ref: '8.2',
          title: 'Risk assessment results',
          documentation: 'required',
          kind: null,
          where: [links.assessments],
          state: assessmentsState(assessments),
        },
        {
          id: 'risk-treatment-results',
          ref: '8.3',
          title: 'Risk treatment results',
          documentation: 'required',
          kind: null,
          where: [links.risks, links.tasks],
          state: treatmentResultsState(risks, tasks),
        },
      ],
    },
    {
      title: clauseTitle('performance'),
      items: [
        optional('9.1', 'Monitoring and measurement plan', 'monitoring_plan'),
        asked.performance,
        asked.auditReport,
        asked.auditProgramme,
        asked.managementReview,
      ],
    },
    {
      title: clauseTitle('improvement'),
      items: [
        optional('10.1', 'Continual improvement', 'improvement_plan'),
        {
          id: 'nonconformities',
          ref: '10.2',
          title: 'Nonconformities and corrective actions',
          documentation: 'conditional',
          kind: null,
          where: [links.nonconformities],
          state: nonconformitiesState(nonconformities, documents),
        },
      ],
    },
    {
      title: 'Annex A controls',
      items: [
        themeItem(soa, 'A.5', 'Organizational', 'organizational'),
        themeItem(soa, 'A.6', 'People', 'people'),
        themeItem(soa, 'A.7', 'Physical', 'physical'),
        themeItem(soa, 'A.8', 'Technological', 'technological'),
      ],
    },
  ];
}

export interface ReadinessSummary {
  /**
   * What the progress counts: items the certificate depends on that Isolator can check in the
   * records. Optional documentation and items to review are left out, so neither moves it.
   */
  tracked: number;
  done: number;
  drafted: number;
  /** Gaps the certificate depends on. Optional and conditional documentation is never one. */
  missing: ReadinessItem[];
  /** What only a Member can settle, whatever its documentation. */
  review: ReadinessItem[];
}

export function readinessSummary(items: ReadinessItem[]): ReadinessSummary {
  const tracked = items.filter(
    (item) => item.documentation !== 'optional' && item.state !== 'Review needed',
  );
  return {
    tracked: tracked.length,
    done: tracked.filter((item) => item.state === 'Done').length,
    drafted: tracked.filter((item) => item.state === 'Drafted').length,
    missing: tracked.filter((item) => item.state === 'Missing'),
    review: items.filter((item) => item.state === 'Review needed'),
  };
}

export interface NextStep {
  text: string;
  to: string;
  label: string;
}

function plural(count: number, one: string, many: string) {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

export function nextStep(
  { risks, assessments }: Pick<ReadinessData, 'risks' | 'assessments'>,
  items: ReadinessItem[],
): NextStep {
  const unconfirmed = risks.filter((risk) => !risk.confirmation).length;
  if (unconfirmed > 0) {
    return {
      text: `${plural(unconfirmed, 'risk has', 'risks have')} no Confirmation yet.`,
      to: '/risks',
      label: 'Review risks',
    };
  }
  if (assessments.some((assessment) => !assessment.completed)) {
    return {
      text: 'Every risk has a Confirmation. Complete the Risk assessment.',
      to: '/risks/assessments',
      label: 'Open Risk assessment',
    };
  }
  // A new Organization starts at the top, with its context. After that, the first item with work
  // Isolator can see: one only a review settles never holds the next step up.
  const started = items.some((item) => item.state === 'Done' || item.state === 'Drafted');
  const next = items.find(
    (item) =>
      item.where.length > 0 && (!started || item.state === 'Missing' || item.state === 'Drafted'),
  );
  if (next) {
    const [where] = next.where;
    return {
      text: `Next on the checklist: ${next.title}.`,
      to: where.to,
      label: `Open ${where.label}`,
    };
  }
  const review = items.filter((item) => item.state === 'Review needed').length;
  if (review > 0) {
    const needs = plural(review, 'item needs', 'items need');
    return {
      text: `Everything Isolator can check is done. ${needs} your review.`,
      to: '/audit-file',
      label: 'Open Audit file',
    };
  }
  return { text: 'The checklist is done.', to: '/audit-file', label: 'Open Audit file' };
}
