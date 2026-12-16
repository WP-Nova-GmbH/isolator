import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers, Question, Row } from '../types';
import { draft, records, today } from './fixture';
import { resourcePlan } from './resource_plan';

const question = (id: string) => resourcePlan.questions.find((entry) => entry.id === id) as Question;
const prefilled = question('time').prefill?.({ records, today }) as Row[];

const answers: Answers = {
  time: [
    { role: 'Information security officer', person: 'm1', time: '1 day a week' },
    { role: 'Owner of risks and Suppliers', person: 'm2', time: '2 hours a month' },
  ],
  budget: '€ 8,000 a year, approved by the management',
  tools: 'Isolator\nPassword manager',
  support: 'Our IT service provider',
};

describe('the resource plan draft', () => {
  it('starts the time table with the information security officer and every Member who owns something', () => {
    expect(prefilled).toEqual([
      { role: 'Information security officer', person: '', time: '' },
      { role: 'Owner of risks, assets, controls, Suppliers, Documents', person: 'm1', time: '' },
      { role: 'Owner of risks, assets, Suppliers, Incidents, Nonconformities, Documents', person: 'm2', time: '' },
    ]);
    expect(question('tools').prefill?.({ records, today })).toEqual(['Isolator']);
  });

  it.each(['en', 'de'] as const)('in %s, has every answer and no gaps when everything is known', (language) => {
    const content = draft(resourcePlan, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Acme GmbH', 'Anna Weber', '1 day a week', '€ 8,000 a year', 'Password manager', 'Our IT service provider', 'Clara Vogel']) {
      expect(content).toContain(fact);
    }
  });

  it('never suggests a budget', () => {
    const content = draft(resourcePlan, 'en', { ...answers, budget: '' });
    expect(content).toContain('3. Budget\n[[TODO: the budget for the ISMS]]');
    expect(content).not.toMatch(/€|EUR|\d+ ?(k|000)/);
  });

  it('marks the time nobody entered for a prefilled row', () => {
    const content = draft(resourcePlan, 'en', { ...answers, time: prefilled });
    expect(content).toContain('- Role: Information security officer\n  Person: [[TODO: who]]\n  Time: [[TODO: how much time]]');
    expect(content).toContain('  Person: Ben Krause\n  Time: [[TODO: how much time]]');
  });
});
