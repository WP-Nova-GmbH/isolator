import { writeDraft } from '../index';
import type { DocumentKind } from '@isolator/document-kinds';
import type { Answers, DraftDocument, DraftRecords, DraftTemplate, Language } from '../types';

// Records for the kinds' tests: a small company with a bit of everything.

export const today = '2026-12-16';

/** A Document; one in force has version 1, confirmed on 2 November 2026. */
export function doc(title: string, kind: DocumentKind, inForce: boolean, ownerId = 'm1'): DraftDocument {
  return {
    title,
    kind,
    ownerId,
    inForce,
    versionInForce: inForce ? 1 : null,
    confirmedOn: inForce ? '2026-11-02' : null,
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
    { name: 'Customer database', type: 'information', location: 'Berlin office', address: '', ownerId: 'm1', technicalOwnerId: 'm2' },
    { name: 'Laptops', type: 'hardware', location: 'Berlin office', address: '', ownerId: null, technicalOwnerId: 'm2' },
    { name: 'Web shop', type: 'software', location: 'AWS eu-central-1', address: '10.0.0.4', ownerId: 'm2', technicalOwnerId: 'm2' },
  ],
  suppliers: [
    { ref: 'S-01', name: 'AWS', provides: 'Cloud hosting', criticality: 'high', handlesPersonalData: true, ownerId: 'm2' },
    { ref: 'S-03', name: 'Lexware', provides: 'Accounting software', criticality: 'low', handlesPersonalData: false, ownerId: null },
    { ref: 'S-02', name: 'Personio', provides: 'HR software', criticality: 'medium', handlesPersonalData: true, ownerId: 'm1' },
  ],
  soa: [
    { ref: 'A.5.2', applicable: false, ownerId: null },
    { ref: 'A.5.31', applicable: true, ownerId: 'm1' },
  ],
  risks: [
    // Treated from high to medium, so no longer above the threshold of 8.
    { ref: 'R-01', title: 'Ransomware on the file server', ownerId: 'm2', score: 16, band: 'high', residualScore: 6, residualBand: 'medium', treatment: 'mitigate', aboveThreshold: false, confirmed: true },
    { ref: 'R-02', title: 'Laptop theft', ownerId: 'm1', score: 9, band: 'medium', residualScore: null, residualBand: null, treatment: null, aboveThreshold: true, confirmed: false },
    { ref: 'R-03', title: 'Cloud outage', ownerId: 'm2', score: 10, band: 'high', residualScore: 10, residualBand: 'high', treatment: 'accept', aboveThreshold: true, confirmed: true },
  ],
  riskCriteria: {
    acceptanceThreshold: 8,
    likelihoodLevels: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'],
    impactLevels: ['Negligible', 'Minor', 'Moderate', 'Major', 'Severe'],
    saved: true,
  },
  nonconformities: [
    { ref: 'NC-001', title: 'Backups not tested since spring', ownerId: 'm2', open: true },
    { ref: 'NC-002', title: 'Visitor log missing', ownerId: 'm1', open: false },
  ],
  incidents: [
    { ref: 'INC-001', title: 'Phishing mail clicked', ownerId: 'm2', open: true },
    { ref: 'INC-002', title: 'Lost USB stick', ownerId: 'm1', open: false },
  ],
  nextRiskAssessment: '2027-03-01',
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
