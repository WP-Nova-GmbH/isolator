import type { DocumentKind } from '@isolator/document-kinds';
import { auditProgramme } from './kinds/audit_programme';
import { awareness } from './kinds/awareness';
import { changePlan } from './kinds/change_plan';
import { communicationPlan } from './kinds/communication_plan';
import { competence } from './kinds/competence';
import { documentControl } from './kinds/document_control';
import { improvementPlan } from './kinds/improvement_plan';
import { informationSecurityPolicy } from './kinds/information_security_policy';
import { interestedParties } from './kinds/interested_parties';
import { internalAuditReport } from './kinds/internal_audit_report';
import { legalRequirements } from './kinds/legal_requirements';
import { managementReview } from './kinds/management_review';
import { monitoringPlan } from './kinds/monitoring_plan';
import { objectives } from './kinds/objectives';
import { organizationContext } from './kinds/organization_context';
import { performanceReport } from './kinds/performance_report';
import { processOverview } from './kinds/process_overview';
import { resourcePlan } from './kinds/resource_plan';
import { riskAssessmentMethodology } from './kinds/risk_assessment_methodology';
import { riskTreatmentMethodology } from './kinds/risk_treatment_methodology';
import { risksAndOpportunities } from './kinds/risks_and_opportunities';
import { roles } from './kinds/roles';
import { scope } from './kinds/scope';
import type { DraftInput, DraftTemplate, Language } from './types';

/**
 * Every Document kind the Readiness checklist asks for, with its template. A test keeps this list
 * equal to the checklist's kinds, so a new checklist row can't go without a draft.
 */
export const DRAFT_KINDS: Partial<Record<DocumentKind, DraftTemplate>> = {
  organization_context: organizationContext,
  interested_parties: interestedParties,
  legal_requirements: legalRequirements,
  scope,
  process_overview: processOverview,
  information_security_policy: informationSecurityPolicy,
  roles,
  risks_and_opportunities: risksAndOpportunities,
  risk_assessment_methodology: riskAssessmentMethodology,
  risk_treatment_methodology: riskTreatmentMethodology,
  objectives,
  change_plan: changePlan,
  resource_plan: resourcePlan,
  competence,
  awareness,
  communication_plan: communicationPlan,
  document_control: documentControl,
  monitoring_plan: monitoringPlan,
  performance_report: performanceReport,
  audit_programme: auditProgramme,
  internal_audit_report: internalAuditReport,
  management_review: managementReview,
  improvement_plan: improvementPlan,
};

const templates = new Map<string, DraftTemplate>(
  Object.values(DRAFT_KINDS)
    .filter((entry): entry is DraftTemplate => entry !== undefined)
    .map((template) => [template.kind, template]),
);

/** The template for a kind, or undefined for a kind outside the Readiness checklist. */
export function draftTemplate(kind: string | null | undefined): DraftTemplate | undefined {
  return kind ? templates.get(kind) : undefined;
}

export function draftableKinds(): DocumentKind[] {
  return [...templates.keys()] as DocumentKind[];
}

/** The title and the text of a draft, in one language. */
export function writeDraft(template: DraftTemplate, language: Language, input: DraftInput) {
  return { title: template.title[language], content: template.draft[language](input) };
}
