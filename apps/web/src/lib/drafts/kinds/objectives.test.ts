import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { draft } from './fixture';
import { objectives } from './objectives';

const row = {
  objective: 'Staff spot phishing',
  measure: 'Share of staff who report the test mail',
  target: '80 %',
  owner: 'm2',
  due: '2027-06-30',
  resources: 'Two hours of training per person',
  evaluation: 'Phishing test every quarter',
};

const answers: Answers = { objectives: [row] };

describe('the objectives draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every objective’s fields and no gaps when everything is known', (language) => {
    const content = draft(objectives, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of Object.values(row).filter((value) => !['m2', '2027-06-30'].includes(value))) {
      expect(content).toContain(fact);
    }
    expect(content).toContain('Ben Krause');
    expect(content).toContain(language === 'en' ? 'Due: 2027-06-30' : 'Fällig: 30.06.2027');
  });

  it('writes each objective as a block of labelled lines', () => {
    expect(draft(objectives, 'en', answers)).toContain(
      [
        '- Objective: Staff spot phishing',
        '  Measure: Share of staff who report the test mail',
        '  Target: 80 %',
        '  Owner: Ben Krause',
        '  Due: 2027-06-30',
        '  Resources: Two hours of training per person',
        '  How it is evaluated: Phishing test every quarter',
      ].join('\n'),
    );
  });

  it('offers risks above the threshold and open Nonconformities as candidates only', () => {
    const content = draft(objectives, 'en', {});
    expect(content).toContain(
      [
        '3. Candidates from your records',
        'Suggestion, keep or delete: as of 2026-12-16, these records may call for an objective.',
        '',
        'Risks above the acceptance threshold:',
        '- R-02 Laptop theft',
        '- R-03 Cloud outage',
        '',
        'Open Nonconformities:',
        '- NC-001 Backups not tested since spring',
      ].join('\n'),
    );
    // No objective is made from them: the objectives are still one gap.
    expect(content).toContain('2. Objectives\n[[TODO: the information security objectives]]');
    expect(countGaps(content)).toBe(1);
  });

  it('leaves out the candidates when there are none', () => {
    expect(draft(objectives, 'en', answers, { risks: [], nonconformities: [] })).not.toContain('Candidates');
  });

  it('marks each empty cell', () => {
    const content = draft(objectives, 'de', { objectives: [{ objective: 'Phishing erkennen' }] });
    expect(content).toContain('- Ziel: Phishing erkennen\n  Messgröße: [[TODO: wie es gemessen wird]]');
    expect(countGaps(content)).toBe(6);
  });
});
