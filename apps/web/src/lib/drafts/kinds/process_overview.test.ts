import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers, Question, Row } from '../types';
import { draft, emptyRecords, records, today } from './fixture';
import { processOverview } from './process_overview';

const owners = processOverview.questions.find((question) => question.id === 'owners') as Question;
const prefilled = owners.prefill?.({ records, today }) as Row[];

const answers: Answers = {
  owners: prefilled.map((row, index) => ({ ...row, owner: index % 2 ? 'm2' : 'm1' })),
  business: 'Sales\nHiring and leaving',
};

describe('the process overview draft', () => {
  it('prefills one row per process for its owner', () => {
    expect(prefilled).toHaveLength(8);
    expect(prefilled.every((row) => row.owner === '')).toBe(true);
  });

  it.each(['en', 'de'] as const)('in %s, has every process and no gaps when everything is known', (language) => {
    const content = draft(processOverview, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Anna Weber', 'Ben Krause', 'Audit programme 2027', 'Management review 2026', 'Hiring and leaving']) {
      expect(content).toContain(fact);
    }
  });

  it('says how far each process has got, from the records', () => {
    const content = draft(processOverview, 'en', answers);
    expect(content).toContain('next Risk assessment due 2027-03-01');
    expect(content).toContain('1 of 2 controls apply');
    expect(content).toContain('3 Documents, 2 of them in force');
    expect(draft(processOverview, 'de', answers)).toContain('nächste Risikobeurteilung fällig am 01.03.2027');
  });

  it('says a process with no records has not started, and never leaves it out', () => {
    const content = draft(processOverview, 'en', {}, emptyRecords('Acme GmbH'));
    expect(content.match(/Status: not started yet/g)).toHaveLength(5);
    expect(content).toContain('- Incident management\n  Owner: [[TODO: who owns this process]]');
    expect(countGaps(content)).toBe(9);
  });

  it('names every owner of a process, and keeps an owner given without a process', () => {
    const owners = [
      { process: 'risk', owner: 'm1' },
      { process: 'risk', owner: 'm2' },
      { process: '', owner: 'm3' },
    ];
    const content = draft(processOverview, 'en', { ...answers, owners });
    expect(content).toContain('- Risk assessment and treatment\n  Owner: Anna Weber, Ben Krause');
    expect(content).toContain('- [[TODO: which process]]\n  Owner: Clara Vogel');
  });

  it('marks the owner of a process removed from the table', () => {
    const content = draft(processOverview, 'en', { ...answers, owners: (answers.owners as Row[]).slice(1) });
    expect(content).toContain('- Risk assessment and treatment\n  Owner: [[TODO: who owns this process]]');
  });
});
