import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { draft, records } from './fixture';
import { improvementPlan } from './improvement_plan';

const answers: Answers = {
  initiatives: [
    { what: 'Move the file server to the cloud', owner: 'm2', due: '2027-06-30' },
    { what: 'Phishing training for all staff', owner: 'm1', due: '2027-03-31' },
  ],
  tracking: 'Each initiative is a Task in Isolator; the management review looks at them.',
};

describe('the improvement plan draft', () => {
  it.each(['en', 'de'] as const)('in %s, has no gaps when everything is answered', (language) => {
    expect(countGaps(draft(improvementPlan, language, answers))).toBe(0);
  });

  it('lists the open Nonconformities with their corrective actions, apart from the initiatives', () => {
    const content = draft(improvementPlan, 'en', answers);
    expect(content).toContain(
      [
        '2. Corrective actions',
        'Corrective actions are Tasks on the Nonconformity in Isolator, each with an owner and a due date once agreed. Open Nonconformities, as of 2026-12-16:',
        '- NC-001 Backups not tested since spring: open',
        '  - Write a backup test plan: done on 2026-11-10',
        '  - Test the backup restore: open, Ben Krause, due 2027-01-15',
        '',
        '3. Improvement initiatives',
        '- What: Move the file server to the cloud',
        '  Owner: Ben Krause',
        '  Due: 2027-06-30',
      ].join('\n'),
    );
    expect(content).not.toContain('NC-002');
  });

  it('writes the initiatives’ dates in German', () => {
    expect(draft(improvementPlan, 'de', answers)).toContain(
      '- Was: Phishing training for all staff\n  Verantwortlich: Anna Weber\n  Fällig: 31.03.2027',
    );
  });

  it('marks an open Nonconformity that has no corrective action yet', () => {
    const content = draft(improvementPlan, 'en', answers, {
      tasks: records.tasks.filter((task) => task.belongsTo?.ref !== 'NC-001'),
    });
    expect(content).toContain(
      '- NC-001 Backups not tested since spring: open\n  - [[TODO: a corrective action, as a Task on NC-001 in Isolator]]',
    );
  });

  it('says when no Nonconformity is open, and marks what is not answered', () => {
    const content = draft(improvementPlan, 'en', {}, { nonconformities: [] });
    expect(content).toContain('No Nonconformity is open in Isolator, as of 2026-12-16.');
    expect(content).toContain('[[TODO: the improvement initiatives, each with its owner and due date, or that there are none]]');
    expect(content).toContain('[[TODO: how improvement is followed up]]');
  });
});
