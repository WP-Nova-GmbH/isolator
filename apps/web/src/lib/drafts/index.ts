import type { DocumentKind } from '@isolator/document-kinds';
import { awareness } from './kinds/awareness';
import { changePlan } from './kinds/change_plan';
import { communicationPlan } from './kinds/communication_plan';
import { competence } from './kinds/competence';
import { documentControl } from './kinds/document_control';
import { informationSecurityPolicy } from './kinds/information_security_policy';
import { interestedParties } from './kinds/interested_parties';
import { legalRequirements } from './kinds/legal_requirements';
import { objectives } from './kinds/objectives';
import { organizationContext } from './kinds/organization_context';
import { processOverview } from './kinds/process_overview';
import { resourcePlan } from './kinds/resource_plan';
import { riskAssessmentMethodology } from './kinds/risk_assessment_methodology';
import { riskTreatmentMethodology } from './kinds/risk_treatment_methodology';
import { risksAndOpportunities } from './kinds/risks_and_opportunities';
import { roles } from './kinds/roles';
import { scope } from './kinds/scope';
import type { DraftInput, DraftTemplate, Language } from './types';

/**
 * Every Document kind the Readiness checklist asks for, with its template, or 'pending' until its
 * batch is built (see tasks/todo.md). A test keeps this list equal to the checklist's kinds.
 */
export const DRAFT_KINDS: Partial<Record<DocumentKind, DraftTemplate | 'pending'>> = {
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
  monitoring_plan: 'pending',
  performance_report: 'pending',
  audit_programme: 'pending',
  internal_audit_report: 'pending',
  management_review: 'pending',
  improvement_plan: 'pending',
};

const templates = new Map<string, DraftTemplate>(
  Object.values(DRAFT_KINDS)
    .filter((entry): entry is DraftTemplate => entry !== undefined && entry !== 'pending')
    .map((template) => [template.kind, template]),
);

/** The template for a kind, or undefined for a kind that has none (yet). */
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
