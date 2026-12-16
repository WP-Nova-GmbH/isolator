// The Document kinds Isolator knows: what a Document is for. The API, its database enum and the
// web app all take them from here.
//
// The clause and Annex A references, and the clause and Annex A theme titles the categories are
// named after, are © ISO/IEC 2022 and not covered by Isolator's MIT licence, see NOTICE. A reference says the kind is relevant to that requirement. It never means a Document
// of the kind meets it, or that a control is implemented.
//
// Ids are stored in the database and in the Audit trail, so an id never changes meaning. Renaming
// one takes a migration and an entry in RENAMED_DOCUMENT_KINDS.

export type DocumentKindCategory =
  | 'context'
  | 'leadership'
  | 'planning'
  | 'support'
  | 'operation'
  | 'performance'
  | 'improvement'
  | 'registers'
  | 'organizational'
  | 'people'
  | 'physical'
  | 'technological'
  | 'general';

export interface DocumentKindCategoryEntry {
  id: DocumentKindCategory;
  label: string;
  /** The clause or Annex A theme the category follows, if any: "4", "A.5". */
  ref: string | null;
}

/** In the order a picker shows them. */
export const DOCUMENT_KIND_CATEGORIES: readonly DocumentKindCategoryEntry[] = [
  { id: 'context', label: 'Context of the organization', ref: '4' },
  { id: 'leadership', label: 'Leadership', ref: '5' },
  { id: 'planning', label: 'Planning', ref: '6' },
  { id: 'support', label: 'Support', ref: '7' },
  { id: 'operation', label: 'Operation', ref: '8' },
  { id: 'performance', label: 'Performance evaluation', ref: '9' },
  { id: 'improvement', label: 'Improvement', ref: '10' },
  { id: 'registers', label: 'Supporting registers', ref: null },
  { id: 'organizational', label: 'Organizational controls', ref: 'A.5' },
  { id: 'people', label: 'People controls', ref: 'A.6' },
  { id: 'physical', label: 'Physical controls', ref: 'A.7' },
  { id: 'technological', label: 'Technological controls', ref: 'A.8' },
  { id: 'general', label: 'General', ref: null },
];

interface KindDefinition {
  id: string;
  label: string;
  category: DocumentKindCategory;
  /** Clauses 4–10 of ISO/IEC 27001:2022 the kind is relevant to: "6.1.2". */
  clauseRefs: readonly string[];
  /** Annex A 2022 controls the kind is relevant to: "A.8.13". */
  controlRefs: readonly string[];
}

/** Every kind, grouped by category in the order of DOCUMENT_KIND_CATEGORIES. */
export const DOCUMENT_KINDS = [
  // 4 Context of the organization
  { id: 'organization_context', label: 'Organizational context', category: 'context', clauseRefs: ['4.1'], controlRefs: [] },
  { id: 'interested_parties', label: 'Interested parties', category: 'context', clauseRefs: ['4.2'], controlRefs: [] },
  { id: 'legal_requirements', label: 'Legal requirements', category: 'context', clauseRefs: ['4.2'], controlRefs: ['A.5.31'] },
  { id: 'scope', label: 'Scope', category: 'context', clauseRefs: ['4.3'], controlRefs: [] },
  { id: 'process_overview', label: 'Process overview', category: 'context', clauseRefs: ['4.4'], controlRefs: [] },

  // 5 Leadership
  { id: 'information_security_policy', label: 'Information security policy', category: 'leadership', clauseRefs: ['5.2'], controlRefs: ['A.5.1'] },
  { id: 'roles', label: 'Roles and responsibilities', category: 'leadership', clauseRefs: ['5.3'], controlRefs: ['A.5.2'] },

  // 6 Planning
  { id: 'risks_and_opportunities', label: 'Risks and opportunities', category: 'planning', clauseRefs: ['6.1.1'], controlRefs: [] },
  { id: 'risk_assessment_methodology', label: 'Risk assessment methodology', category: 'planning', clauseRefs: ['6.1.2'], controlRefs: [] },
  { id: 'risk_treatment_methodology', label: 'Risk treatment methodology', category: 'planning', clauseRefs: ['6.1.3'], controlRefs: [] },
  { id: 'risk_register', label: 'Risk register', category: 'planning', clauseRefs: ['6.1.2'], controlRefs: [] },
  { id: 'risk_treatment_plan', label: 'Risk treatment plan', category: 'planning', clauseRefs: ['6.1.3'], controlRefs: [] },
  { id: 'statement_of_applicability', label: 'Statement of Applicability', category: 'planning', clauseRefs: ['6.1.3'], controlRefs: [] },
  { id: 'objectives', label: 'Information security objectives', category: 'planning', clauseRefs: ['6.2'], controlRefs: [] },
  { id: 'change_plan', label: 'ISMS change plan', category: 'planning', clauseRefs: ['6.3'], controlRefs: [] },

  // 7 Support
  { id: 'resource_plan', label: 'Resource plan', category: 'support', clauseRefs: ['7.1'], controlRefs: [] },
  { id: 'competence', label: 'Competence records', category: 'support', clauseRefs: ['7.2'], controlRefs: [] },
  { id: 'awareness', label: 'Awareness records', category: 'support', clauseRefs: ['7.3'], controlRefs: [] },
  { id: 'communication_plan', label: 'Communication plan', category: 'support', clauseRefs: ['7.4'], controlRefs: [] },
  { id: 'document_control', label: 'Document control', category: 'support', clauseRefs: ['7.5'], controlRefs: [] },

  // 8 Operation
  { id: 'risk_assessment_results', label: 'Risk assessment results', category: 'operation', clauseRefs: ['8.2'], controlRefs: [] },
  { id: 'risk_treatment_results', label: 'Risk treatment results', category: 'operation', clauseRefs: ['8.3'], controlRefs: [] },

  // 9 Performance evaluation
  { id: 'monitoring_plan', label: 'Monitoring and measurement plan', category: 'performance', clauseRefs: ['9.1'], controlRefs: [] },
  { id: 'performance_report', label: 'Performance report', category: 'performance', clauseRefs: ['9.1'], controlRefs: [] },
  { id: 'audit_programme', label: 'Internal audit programme', category: 'performance', clauseRefs: ['9.2.2'], controlRefs: [] },
  { id: 'internal_audit_report', label: 'Internal audit report', category: 'performance', clauseRefs: ['9.2'], controlRefs: [] },
  { id: 'management_review', label: 'Management review', category: 'performance', clauseRefs: ['9.3'], controlRefs: [] },

  // 10 Improvement
  { id: 'corrective_actions', label: 'Corrective actions', category: 'improvement', clauseRefs: ['10.2'], controlRefs: [] },
  { id: 'improvement_plan', label: 'Improvement plan', category: 'improvement', clauseRefs: ['10.1'], controlRefs: [] },

  // Supporting registers. Isolator keeps most of these as registers of their own; a Document of
  // the kind holds one kept elsewhere, or a snapshot of it.
  { id: 'asset_inventory', label: 'Asset inventory', category: 'registers', clauseRefs: [], controlRefs: ['A.5.9'] },
  { id: 'supplier_register', label: 'Supplier register', category: 'registers', clauseRefs: [], controlRefs: ['A.5.19'] },
  { id: 'incident_register', label: 'Incident register', category: 'registers', clauseRefs: [], controlRefs: ['A.5.26', 'A.5.27'] },
  // Evidence that controls operate. Not A.5.28, which is about evidence of incidents.
  { id: 'evidence_register', label: 'Evidence register', category: 'registers', clauseRefs: [], controlRefs: [] },

  // A.5 Organizational controls
  { id: 'access_control_policy', label: 'Access control policy', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.15', 'A.5.18'] },
  { id: 'identity_management_policy', label: 'Identity management policy', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.16'] },
  { id: 'information_classification_policy', label: 'Information classification policy', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.12', 'A.5.13'] },
  { id: 'information_transfer_policy', label: 'Information transfer policy', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.14'] },
  { id: 'acceptable_use_policy', label: 'Acceptable use policy', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.10'] },
  { id: 'supplier_security_policy', label: 'Supplier security policy', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.19', 'A.5.20', 'A.5.21', 'A.5.22'] },
  { id: 'cloud_security_policy', label: 'Cloud security policy', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.23'] },
  { id: 'incident_response_procedure', label: 'Incident response procedure', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.24', 'A.5.25', 'A.5.26'] },
  { id: 'business_continuity_plan', label: 'Business continuity plan', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.29'] },
  { id: 'disaster_recovery_plan', label: 'Disaster recovery plan', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.30'] },
  { id: 'data_protection_policy', label: 'Data protection policy', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.34'] },
  { id: 'threat_intelligence_procedure', label: 'Threat intelligence procedure', category: 'organizational', clauseRefs: [], controlRefs: ['A.5.7'] },

  // A.6 People controls
  { id: 'personnel_security_policy', label: 'Personnel security policy', category: 'people', clauseRefs: [], controlRefs: ['A.6.1', 'A.6.2', 'A.6.4', 'A.6.6'] },
  { id: 'onboarding_procedure', label: 'Onboarding procedure', category: 'people', clauseRefs: [], controlRefs: ['A.6.1', 'A.6.2'] },
  { id: 'offboarding_procedure', label: 'Offboarding procedure', category: 'people', clauseRefs: [], controlRefs: ['A.5.11', 'A.5.18', 'A.6.5'] },
  { id: 'remote_work_policy', label: 'Remote work policy', category: 'people', clauseRefs: [], controlRefs: ['A.6.7'] },
  { id: 'security_awareness_programme', label: 'Security awareness programme', category: 'people', clauseRefs: ['7.3'], controlRefs: ['A.6.3'] },

  // A.7 Physical controls
  { id: 'physical_security_policy', label: 'Physical security policy', category: 'physical', clauseRefs: [], controlRefs: ['A.7.1', 'A.7.2', 'A.7.3', 'A.7.4'] },
  { id: 'clear_desk_policy', label: 'Clear desk and screen policy', category: 'physical', clauseRefs: [], controlRefs: ['A.7.7'] },
  { id: 'equipment_security_policy', label: 'Equipment security policy', category: 'physical', clauseRefs: [], controlRefs: ['A.7.8', 'A.7.9', 'A.7.13'] },
  { id: 'secure_disposal_procedure', label: 'Secure disposal procedure', category: 'physical', clauseRefs: [], controlRefs: ['A.7.10', 'A.7.14'] },

  // A.8 Technological controls
  { id: 'endpoint_security_policy', label: 'Endpoint security policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.1'] },
  { id: 'password_policy', label: 'Password policy', category: 'technological', clauseRefs: [], controlRefs: ['A.5.17', 'A.8.5'] },
  { id: 'malware_protection_policy', label: 'Malware protection policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.7'] },
  { id: 'vulnerability_management_procedure', label: 'Vulnerability management procedure', category: 'technological', clauseRefs: [], controlRefs: ['A.8.8'] },
  { id: 'configuration_management_policy', label: 'Configuration management policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.9'] },
  { id: 'data_deletion_policy', label: 'Data deletion policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.10'] },
  { id: 'data_leakage_prevention_policy', label: 'Data leakage prevention policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.12'] },
  { id: 'backup_policy', label: 'Backup policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.13'] },
  { id: 'logging_and_monitoring_policy', label: 'Logging and monitoring policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.15', 'A.8.16'] },
  { id: 'network_security_policy', label: 'Network security policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.20', 'A.8.21', 'A.8.22'] },
  { id: 'cryptography_policy', label: 'Cryptography policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.24'] },
  { id: 'secure_development_policy', label: 'Secure development policy', category: 'technological', clauseRefs: [], controlRefs: ['A.8.25'] },
  { id: 'change_management_procedure', label: 'Change management procedure', category: 'technological', clauseRefs: [], controlRefs: ['A.8.32'] },
  { id: 'security_testing_procedure', label: 'Security testing procedure', category: 'technological', clauseRefs: [], controlRefs: ['A.8.29'] },

  // General: for what fits no kind above. A generic policy never stands in for the information
  // security policy.
  { id: 'policy', label: 'Policy', category: 'general', clauseRefs: [], controlRefs: [] },
  { id: 'procedure', label: 'Procedure', category: 'general', clauseRefs: [], controlRefs: [] },
  { id: 'assessment', label: 'Assessment', category: 'general', clauseRefs: [], controlRefs: [] },
  { id: 'inventory', label: 'Inventory', category: 'general', clauseRefs: [], controlRefs: [] },
  { id: 'reference', label: 'Reference material', category: 'general', clauseRefs: [], controlRefs: [] },
  { id: 'other', label: 'Other', category: 'general', clauseRefs: [], controlRefs: [] },
] as const satisfies readonly KindDefinition[];

export type DocumentKind = (typeof DOCUMENT_KINDS)[number]['id'];

export interface DocumentKindEntry extends KindDefinition {
  id: DocumentKind;
}

/** The ids alone, for the database enum and request validation. */
export const DOCUMENT_KIND_IDS = DOCUMENT_KINDS.map((kind) => kind.id) as [
  DocumentKind,
  ...DocumentKind[],
];

/**
 * Ids that were renamed. Audit trail entries from before keep the old id, since the trail is never
 * rewritten, and old links can still carry one.
 */
export const RENAMED_DOCUMENT_KINDS: Readonly<Record<string, DocumentKind>> = {
  risk_methodology: 'risk_assessment_methodology',
  internal_audit: 'internal_audit_report',
};

const byId = new Map<string, DocumentKindEntry>(DOCUMENT_KINDS.map((kind) => [kind.id, kind]));

/** The kind an id names today, following renames. Undefined for an id Isolator never had. */
export function documentKind(id: string): DocumentKindEntry | undefined {
  return byId.get(RENAMED_DOCUMENT_KINDS[id] ?? id);
}

/** The label for any id, including a renamed one. An unknown id is shown as it is. */
export function documentKindLabel(id: string): string {
  return documentKind(id)?.label ?? id;
}

/** Its clause references first, then its Annex A ones. */
export function documentKindRefs(kind: DocumentKindEntry): string[] {
  return [...kind.clauseRefs, ...kind.controlRefs];
}

/**
 * Starts a gap: a fact a drafted Document still needs, written `[[TODO: what is missing]]`. The
 * marker is the same in every language, so a version with gaps can be found and refused
 * Confirmation wherever its text came from.
 */
export const GAP_MARKER = '[[TODO:';

/** How many gaps the text still has. A marker counts even if its closing brackets were lost. */
export function countGaps(text: string): number {
  return text.split(GAP_MARKER).length - 1;
}

// What a draft question is, without how the web app prefills it. The web app defines each kind's
// questions; the API gets them with a chat about a draft, checks them, and builds the shape of
// the answers from them. See spec/SPEC-document-drafts-chat.md.

export interface ChoiceOptionShape {
  value: string;
  /** English, like the rest of the interface. */
  label: string;
}

/** A table question's column. A Member column holds the Member's id. */
export type ColumnShape<Option extends ChoiceOptionShape = ChoiceOptionShape> = {
  id: string;
  label: string;
} & (
  | { type: 'text' | 'longText' | 'date' | 'member' }
  | { type: 'choice'; options: readonly Option[] }
);

export type QuestionShape<Option extends ChoiceOptionShape = ChoiceOptionShape> = {
  id: string;
  /** English, like the rest of the interface. */
  label: string;
  hint?: string;
} & (
  | { type: 'text' | 'longText' | 'date' | 'member' }
  | { type: 'lines' }
  | { type: 'choice'; options: readonly Option[] }
  | { type: 'yesNo' }
  | { type: 'table'; columns: readonly ColumnShape<Option>[] }
);

/** How long a chat about a draft may get: the Member's messages, and the characters in each. */
export const DRAFT_CHAT_LIMITS = { memberMessages: 50, messageLength: 4000 } as const;
