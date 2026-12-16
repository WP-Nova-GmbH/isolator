import { writeDraft } from '../index';
import type { Answers, DraftRecords, DraftTemplate, Language } from '../types';

// Records for the kinds' tests: a small company with a bit of everything.

export const today = '2026-12-16';

export const records: DraftRecords = {
  organizationName: 'Acme GmbH',
  members: [
    { id: 'm1', name: 'Anna Weber', role: 'administrator' },
    { id: 'm2', name: 'Ben Krause', role: 'editor' },
  ],
  assets: [
    { name: 'Customer database', type: 'information', location: 'Berlin office', address: '' },
    { name: 'Laptops', type: 'hardware', location: 'Berlin office', address: '' },
    { name: 'Web shop', type: 'software', location: 'AWS eu-central-1', address: '10.0.0.4' },
  ],
  suppliers: [
    { ref: 'S-01', name: 'AWS', provides: 'Cloud hosting', criticality: 'high', handlesPersonalData: true },
    { ref: 'S-03', name: 'Lexware', provides: 'Accounting software', criticality: 'low', handlesPersonalData: false },
    { ref: 'S-02', name: 'Personio', provides: 'HR software', criticality: 'medium', handlesPersonalData: true },
  ],
  soa: [
    { ref: 'A.5.2', applicable: false },
    { ref: 'A.5.31', applicable: true },
  ],
  nextRiskAssessment: '2027-03-01',
  documents: [
    { title: 'Audit programme 2027', kind: 'audit_programme', inForce: false },
    { title: 'Management review 2026', kind: 'management_review', inForce: true },
    { title: 'Scope of the ISMS', kind: 'scope', inForce: true },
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
