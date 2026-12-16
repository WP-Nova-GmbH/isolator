import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers, Question, Row } from '../types';
import { competence } from './competence';
import { draft, records, today } from './fixture';

const prefilled = (competence.questions.find((q) => q.id === 'evidence') as Question).prefill?.({
  records,
  today,
}) as Row[];

const answers: Answers = {
  needed: [{ role: 'Information security officer', competence: 'ISO 27001 foundation course' }],
  evidence: [
    { person: 'm1', evidence: 'ISO 27001 Foundation certificate', date: '2026-03-12' },
    { person: 'm2', evidence: 'Ten years as system administrator', date: '2026-01-01' },
    { person: 'm3', evidence: 'Internal auditor course', date: '2025-11-20' },
  ],
  training: [{ training: 'Lead implementer course', who: 'm1', when: '2027-05-04' }],
};

describe('the competence records draft', () => {
  it('starts the evidence table with one row per Member', () => {
    expect(prefilled).toEqual([
      { person: 'm1', evidence: '', date: '' },
      { person: 'm2', evidence: '', date: '' },
      { person: 'm3', evidence: '', date: '' },
    ]);
  });

  it.each(['en', 'de'] as const)('in %s, has every person and no gaps when everything is known', (language) => {
    const content = draft(competence, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Acme GmbH', 'ISO 27001 Foundation certificate', 'Internal auditor course', 'Lead implementer course', 'Clara Vogel']) {
      expect(content).toContain(fact);
    }
    expect(content).toContain(language === 'en' ? 'Date: 2026-03-12' : 'Datum: 12.03.2026');
  });

  it('lists each Member with their Role in Isolator and what they are responsible for', () => {
    expect(draft(competence, 'en', answers)).toContain(
      [
        '- Person: Ben Krause',
        '  Role in Isolator: Editor',
        '  Responsible for: risks, assets, Suppliers, Incidents, Nonconformities, Documents',
        '  Evidence: Ten years as system administrator',
        '  Date: 2026-01-01',
      ].join('\n'),
    );
  });

  it('names each Member without evidence of competence in a gap', () => {
    const content = draft(competence, 'en', { ...answers, evidence: prefilled.slice(0, 2) });
    expect(content).toContain(
      '- Person: Clara Vogel\n  Role in Isolator: Reviewer\n  Evidence: [[TODO: training, certificate or experience that shows the competence of Clara Vogel]]',
    );
    expect(content).toContain('[[TODO: training, certificate or experience that shows the competence of Anna Weber]]');
    expect(countGaps(content)).toBe(3);
  });
});
