import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { changePlan } from './change_plan';
import { draft } from './fixture';

const answers: Answers = {
  identifying: 'Proposed in the monthly ISMS meeting and approved by the information security officer.',
  planning: 'Each change gets a purpose, the people affected, what it needs and an owner.',
  hasChanges: true,
  changes: [{ change: 'Move the file server to the cloud', reason: 'End of the old hardware', owner: 'm2', due: '2027-04-30' }],
};

describe('the ISMS change plan draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every answer and no gaps when everything is known', (language) => {
    const content = draft(changePlan, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Acme GmbH', 'monthly ISMS meeting', 'an owner', 'Move the file server to the cloud', 'End of the old hardware', 'Ben Krause']) {
      expect(content).toContain(fact);
    }
  });

  it('writes “no changes planned now” as a statement, not a gap', () => {
    const content = draft(changePlan, 'en', { ...answers, hasChanges: false, changes: [] });
    expect(content).toContain('4. Changes planned now\nAs of 2026-12-16, no changes to the ISMS are planned.');
    expect(countGaps(content)).toBe(0);
    expect(draft(changePlan, 'de', { ...answers, hasChanges: false, changes: [] })).toContain(
      'Stand 16.12.2026 sind keine Änderungen am ISMS geplant.',
    );
  });

  it('keeps changes listed after a no, and asks only which changes after a yes', () => {
    expect(draft(changePlan, 'en', { ...answers, hasChanges: false })).toContain(
      '[[TODO: whether these changes are planned, as the answer was that none are]]\n- Change: Move the file server to the cloud',
    );
    expect(draft(changePlan, 'de', { ...answers, hasChanges: true, changes: [] })).toContain(
      '[[TODO: die derzeit geplanten Änderungen]]',
    );
  });

  it('marks the planned changes when the question wasn’t answered', () => {
    const content = draft(changePlan, 'en', { identifying: answers.identifying, planning: answers.planning });
    expect(content).toContain('[[TODO: the changes planned now, or that there are none]]');
    expect(countGaps(content)).toBe(1);
  });
});
