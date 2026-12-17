import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import { prefilledAnswers } from '../answers';
import type { Answers } from '../types';
import { draft, records, today } from './fixture';
import { performanceReport } from './performance_report';

const prefilled = prefilledAnswers(performanceReport.questions, { records, today });
const answers: Answers = { ...prefilled, conclusion: 'Fewer incidents than last year; backups need attention.' };

describe('the performance report draft', () => {
  it('starts with the 12 months up to today', () => {
    expect(prefilled).toEqual({ from: '2025-12-17', to: '2026-12-16' });
  });

  it.each(['en', 'de'] as const)('in %s, has no gaps when the period and the conclusion are given', (language) => {
    expect(countGaps(draft(performanceReport, language, answers))).toBe(0);
  });

  it('names the period and the drafting day, and says which figures are which', () => {
    const content = draft(performanceReport, 'en', answers);
    expect(content).toContain('from 2025-12-17 to 2026-12-16');
    expect(content).toContain(
      'Drafted on 2026-12-16. The figures under 3 are counted for the period, by the dates the records carry. Isolator keeps no history of the figures under 4, so they are as they stood on 2026-12-16.',
    );
    expect(content).toContain('3. In the period');
    expect(content).toContain('4. As of 2026-12-16');
  });

  it('counts what happened in the period', () => {
    expect(draft(performanceReport, 'en', answers)).toContain(
      [
        '- Incidents that occurred: 2 (INC-001, INC-002)',
        '- Incidents closed: 1 (INC-002)',
        '- Nonconformities found: 1 (NC-001)',
        '- Nonconformities closed: 1 (NC-002)',
        '- Tasks done: 2',
        '- Supplier reviews held: 2 (No concerns: 1, Concerns: 1)',
        '  - AWS on 2026-09-15: Concerns',
        '- Risk assessments completed: 1 (“Risk assessment 2026” on 2026-03-01)',
        '- Evidence that expired: 1',
        '  - A.8.13 Backup report, on 2026-11-30',
      ].join('\n'),
    );
  });

  it('gives the rest as it stood on the drafting day, quoting the latest Risk assessment', () => {
    expect(draft(performanceReport, 'en', answers)).toContain(
      [
        'Risks are counted by their rating after treatment, where they have one.',
        '- Open risks: 3 (Medium: 2, High: 1)',
        '- Risks above the acceptance threshold of 8: 2 (R-02, R-03)',
        '- Latest completed Risk assessment: “Risk assessment 2026”, completed on 2026-03-01; above the acceptance threshold: 2',
        '- Overdue Tasks: 1',
        '  - Encrypt the laptops, due 2026-12-01',
        '- Overdue Supplier reviews: 1',
        '  - Personio, due 2026-12-01',
        '- Applicable controls: 1 (Implemented: 1)',
        '- Controls not applicable: 1',
        '- Failing checks in scans: 2 (server scan of Web shop: 2)',
      ].join('\n'),
    );
  });

  it('writes the figures in German, with German dates', () => {
    const content = draft(performanceReport, 'de', answers);
    expect(content).toContain('- Aufgetretene Sicherheitsvorfälle: 2 (INC-001, INC-002)');
    expect(content).toContain('- Durchgeführte Lieferantenbewertungen: 2 (Keine Bedenken: 1, Bedenken: 1)\n  - AWS am 15.09.2026: Bedenken');
    expect(content).toContain('- Offene Risiken: 3 (Mittel: 2, Hoch: 1)');
    expect(content).toContain('- Überfällige Aufgaben: 1\n  - Encrypt the laptops, fällig am 01.12.2026');
    expect(content).toContain('4. Stand 16.12.2026');
  });

  it('counts the period the Member chose', () => {
    const content = draft(performanceReport, 'en', { ...answers, from: '2026-07-01', to: '2026-12-16' });
    expect(content).toContain('- Incidents that occurred: 1 (INC-001)');
    expect(content).toContain('- Supplier reviews held: 1 (Concerns: 1)\n  - AWS on 2026-09-15: Concerns');
    expect(content).toContain('- Risk assessments completed: 0');
  });

  it('says when no asset is scanned, and when no Risk assessment is completed yet', () => {
    const content = draft(performanceReport, 'en', answers, { scans: [], riskAssessments: [] });
    expect(content).toContain('- Scans: no server or repository is scanned in Isolator');
    expect(content).toContain('- Latest completed Risk assessment: none');
  });

  it('counts nothing without a period that starts before it ends, and marks the conclusion when not given', () => {
    const content = draft(performanceReport, 'en', { from: '2026-12-16', to: '2026-01-01' });
    expect(content).toContain('[[TODO: a period that starts before it ends]]');
    expect(content).not.toContain('Incidents that occurred');
    expect(content).toContain('[[TODO: what the figures show, and what follows from them]]');
    expect(draft(performanceReport, 'de', {})).toContain('[[TODO: von wann]]');
  });
});
