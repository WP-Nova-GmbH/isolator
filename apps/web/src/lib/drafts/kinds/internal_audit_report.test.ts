import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import { prefilledAnswers } from '../answers';
import type { Answers } from '../types';
import { draft, records, today } from './fixture';
import { internalAuditReport } from './internal_audit_report';

const prefilled = prefilledAnswers(internalAuditReport.questions, { records, today });

const answers: Answers = {
  ...prefilled,
  date: '2026-11-05',
  auditor: 'm3',
  areas: 'Backups\nAccess control',
  conclusion: 'The ISMS works as planned, apart from the backup tests.',
};

describe('the internal audit report draft', () => {
  it('starts with the Nonconformities found in an audit, and criteria from the programme', () => {
    expect(prefilled.findings).toEqual([{ finding: 'Backups not tested since spring', nonconformity: 'NC-001' }]);
    expect(prefilled.criteria).toBe('As set out in the internal audit programme “Audit programme 2027”.');
  });

  it.each(['en', 'de'] as const)('in %s, has no gaps when everything is answered', (language) => {
    expect(countGaps(draft(internalAuditReport, language, answers))).toBe(0);
  });

  it('names the audit, the auditor, and the scope and programme Documents', () => {
    expect(draft(internalAuditReport, 'en', answers)).toContain(
      '- Date: 2026-11-05\n- Auditor: Clara Vogel\n- Scope: “Scope of the ISMS”\n- Programme: “Audit programme 2027”',
    );
    expect(draft(internalAuditReport, 'de', answers)).toContain('- Datum: 05.11.2026\n- Auditor: Clara Vogel');
  });

  it('writes the suggested criteria in German, but keeps criteria the Member wrote', () => {
    expect(draft(internalAuditReport, 'de', answers)).toContain(
      'Wie im Auditprogramm „Audit programme 2027“ festgelegt.',
    );
    expect(draft(internalAuditReport, 'de', { ...answers, criteria: 'ISO/IEC 27001 and our policies' })).toContain(
      'ISO/IEC 27001 and our policies',
    );
  });

  it('lists the findings, suggests recording nonconformities, and names no Nonconformity for an observation', () => {
    const content = draft(internalAuditReport, 'en', {
      ...answers,
      findings: [...(prefilled.findings as []), { finding: 'Visitor badges not returned', nonconformity: '' }],
    });
    expect(content).toContain(
      'Suggestion, keep or delete: a finding that is a nonconformity is recorded as a Nonconformity in Isolator, where its correction is followed up.\n- Finding: Backups not tested since spring\n  Nonconformity: NC-001\n- Finding: Visitor badges not returned\n\n6. Conclusion',
    );
  });

  it('marks what is not answered', () => {
    const content = draft(internalAuditReport, 'en', {}, { documents: [], nonconformities: [] });
    for (const missing of [
      'when',
      'who',
      'the title of the scope Document',
      'the title of the audit programme',
      'the areas audited',
      'the criteria the audit checked against',
      'the findings, or that there were none',
      'what the audit concludes',
    ]) {
      expect(content).toContain(`[[TODO: ${missing}]]`);
    }
  });
});
