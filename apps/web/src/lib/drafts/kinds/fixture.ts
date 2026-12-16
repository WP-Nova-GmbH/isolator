import { writeDraft } from '../index';
import type { DocumentKind } from '@isolator/document-kinds';
import { shapeRecords } from '../records';
import type { Answers, DraftDocument, DraftRecords, DraftTemplate, Language } from '../types';

// Records for the kinds' tests: a small company with a bit of everything.

export const today = '2026-12-16';

/** Records with nothing in them, as a new Organization has. */
export function emptyRecords(organizationName = ''): DraftRecords {
  return shapeRecords({}, { organizationName, members: [] });
}

/** A Document; one in force has version 1, confirmed on 2 November 2026. */
export function doc(title: string, kind: DocumentKind, inForce: boolean, ownerId = 'm1'): DraftDocument {
  return {
    title,
    kind,
    ownerId,
    versionInForce: inForce ? 1 : null,
    confirmedOn: inForce ? '2026-11-02' : null,
    datedOn: null,
  };
}

export const records: DraftRecords = {
  organizationName: 'Acme GmbH',
  members: [
    { id: 'm1', name: 'Anna Weber', role: 'administrator' },
    { id: 'm2', name: 'Ben Krause', role: 'editor' },
    { id: 'm3', name: 'Clara Vogel', role: 'reviewer' },
  ],
  assets: [
    { name: 'Customer database', type: 'information', location: 'Berlin office', ownerId: 'm1', technicalOwnerId: 'm2' },
    { name: 'Laptops', type: 'hardware', location: 'Berlin office', ownerId: null, technicalOwnerId: 'm2' },
    { name: 'Web shop', type: 'software', location: 'AWS eu-central-1', ownerId: 'm2', technicalOwnerId: 'm2' },
  ],
  // Personio's review is overdue.
  suppliers: [
    { ref: 'S-01', name: 'AWS', provides: 'Cloud hosting', criticality: 'high', handlesPersonalData: true, ownerId: 'm2', nextReviewOn: '2027-09-15' },
    { ref: 'S-03', name: 'Lexware', provides: 'Accounting software', criticality: 'low', handlesPersonalData: false, ownerId: null, nextReviewOn: '2027-03-01' },
    { ref: 'S-02', name: 'Personio', provides: 'HR software', criticality: 'medium', handlesPersonalData: true, ownerId: 'm1', nextReviewOn: '2026-12-01' },
  ],
  soa: [
    { ref: 'A.5.2', applicable: false, status: 'not_started', ownerId: null },
    { ref: 'A.5.31', applicable: true, status: 'implemented', ownerId: 'm1' },
  ],
  risks: [
    // Treated from high to medium, so no longer above the threshold of 8.
    { ref: 'R-01', title: 'Ransomware on the file server', ownerId: 'm2', band: 'high', residualBand: 'medium', treatment: 'mitigate', aboveThreshold: false, confirmed: true },
    { ref: 'R-02', title: 'Laptop theft', ownerId: 'm1', band: 'medium', residualBand: null, treatment: null, aboveThreshold: true, confirmed: false },
    { ref: 'R-03', title: 'Cloud outage', ownerId: 'm2', band: 'high', residualBand: 'high', treatment: 'accept', aboveThreshold: true, confirmed: true },
  ],
  riskCriteria: {
    acceptanceThreshold: 8,
    likelihoodLevels: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'],
    impactLevels: ['Negligible', 'Minor', 'Moderate', 'Major', 'Severe'],
    saved: true,
  },
  // NC-002 was found before the last 12 months and closed within them.
  nonconformities: [
    { ref: 'NC-001', title: 'Backups not tested since spring', ownerId: 'm2', open: true, foundIn: 'Internal audit 2026', foundOn: '2026-10-01', closedOn: null },
    { ref: 'NC-002', title: 'Visitor log missing', ownerId: 'm1', open: false, foundIn: 'Walk-through by the ISO', foundOn: '2025-11-20', closedOn: '2026-01-15' },
  ],
  incidents: [
    { ref: 'INC-001', title: 'Phishing mail clicked', ownerId: 'm2', open: true, occurredOn: '2026-11-20', closedOn: null },
    { ref: 'INC-002', title: 'Lost USB stick', ownerId: 'm1', open: false, occurredOn: '2026-03-04', closedOn: '2026-03-10' },
  ],
  nextRiskAssessment: '2027-03-01',
  riskAssessments: [
    { title: 'Risk assessment 2025', date: '2025-03-01', completed: true, risks: 2, aboveThreshold: 1 },
    { title: 'Risk assessment 2026', date: '2026-03-01', completed: true, risks: 3, aboveThreshold: 2 },
  ],
  tasks: [
    { title: 'Put up a visitor log', ownerId: 'm1', dueOn: '2026-01-31', state: 'done', doneOn: '2026-01-10', belongsTo: { kind: 'nonconformity', ref: 'NC-002' } },
    // Past its due date, so overdue.
    { title: 'Encrypt the laptops', ownerId: 'm1', dueOn: '2026-12-01', state: 'open', doneOn: null, belongsTo: { kind: 'risk', ref: 'R-02' } },
    { title: 'Write a backup test plan', ownerId: 'm2', dueOn: '2026-12-31', state: 'done', doneOn: '2026-11-10', belongsTo: { kind: 'nonconformity', ref: 'NC-001' } },
    { title: 'Test the backup restore', ownerId: 'm2', dueOn: '2027-01-15', state: 'open', doneOn: null, belongsTo: { kind: 'nonconformity', ref: 'NC-001' } },
    { title: 'Sign the DPA with Personio', ownerId: null, dueOn: null, state: 'proposed', doneOn: null, belongsTo: { kind: 'supplier', ref: 'S-02' } },
  ],
  evidence: [
    { ref: 'A.5.15', title: 'Access review', expiresOn: '2027-02-01' },
    { ref: 'A.5.31', title: 'Legal register', expiresOn: null },
    { ref: 'A.8.13', title: 'Backup report', expiresOn: '2026-11-30' },
  ],
  supplierReviews: [
    { supplier: 'AWS', reviewedOn: '2025-09-10', outcome: 'no_concerns' },
    { supplier: 'Personio', reviewedOn: '2026-06-01', outcome: 'no_concerns' },
    { supplier: 'AWS', reviewedOn: '2026-09-15', outcome: 'concerns' },
  ],
  scans: [{ asset: 'Web shop', source: 'server', failing: 2, notRun: 0, lastScanOn: '2026-12-15' }],
  documents: [
    doc('Audit programme 2027', 'audit_programme', false),
    doc('Management review 2026', 'management_review', true, 'm2'),
    doc('Scope of the ISMS', 'scope', true),
  ],
};

export function draft(
  template: DraftTemplate,
  language: Language,
  answers: Answers,
  overrides: Partial<DraftRecords> = {},
): string {
  return writeDraft(template, language, { records: { ...records, ...overrides }, answers, today }).content;
}
