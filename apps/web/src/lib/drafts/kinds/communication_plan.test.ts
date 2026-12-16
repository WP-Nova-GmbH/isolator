import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers, Question, Row } from '../types';
import { communicationPlan } from './communication_plan';
import { draft, records, today } from './fixture';

const suggested = (communicationPlan.questions[0] as Question).prefill?.({ records, today }) as Row[];

const filled = suggested.map((row) => ({ ...row, when: 'As needed', withWhom: 'Staff', how: 'Email' }));

describe('the communication plan draft', () => {
  it('suggests five rows, with only what and who filled in', () => {
    expect(suggested.map((row) => [row.what, row.who])).toEqual([
      ['Incident reports', 'The Incident’s owner'],
      ['Nonconformities and their correction', 'The Nonconformity’s owner'],
      ['Results of Risk assessments', 'The risk owners'],
      ['The information security policy', 'The information security officer'],
      ['Results of the management review', 'The management'],
    ]);
    expect(suggested.every((row) => !row.when && !row.withWhom && !row.how)).toBe(true);
  });

  it.each(['en', 'de'] as const)('in %s, has every row and no gaps when every cell is filled', (language) => {
    const content = draft(communicationPlan, language, { plan: filled });
    expect(countGaps(content)).toBe(0);
    expect(content.split(language === 'en' ? '\n- What: ' : '\n- Was: ').length - 1).toBe(suggested.length);
  });

  it('writes a suggestion the Member left as it was in the draft’s language, and an edited one as written', () => {
    const plan = [filled[0], { ...filled[3], what: 'Our policy, on the intranet' }];
    const content = draft(communicationPlan, 'de', { plan });
    expect(content).toContain('- Was: Gemeldete Sicherheitsvorfälle');
    expect(content).toContain('  Wer: Die für den Sicherheitsvorfall verantwortliche Person');
    expect(content).toContain('- Was: Our policy, on the intranet');
    expect(content).toContain('  Wer: Informationssicherheitsbeauftragte/r (ISB)');
    expect(content).not.toMatch(/Incident reports|owner|officer/);
  });

  it('drops a suggested row whose cells the Member emptied', () => {
    const emptied = { ...suggested[0], what: '', who: '' };
    expect(draft(communicationPlan, 'en', { plan: [emptied, filled[1]] })).not.toContain('[[TODO: what]]');
  });

  it('leaves out the rows the Member removed, and marks empty cells', () => {
    const answers: Answers = { plan: [suggested[0], filled[3]] };
    const content = draft(communicationPlan, 'en', answers);
    expect(content).not.toContain('Results of Risk assessments');
    expect(content).toContain('- What: Incident reports\n  When: [[TODO: when]]\n  With whom: [[TODO: with whom]]\n  How: [[TODO: how]]\n  Who: The Incident’s owner');
    expect(countGaps(content)).toBe(3);
  });

  it('names the owners of risks and of open Incidents and Nonconformities', () => {
    expect(draft(communicationPlan, 'en', { plan: filled })).toContain(
      'The owners of risks, Incidents and Nonconformities, as of 2026-12-16:\n- Risks: Anna Weber, Ben Krause\n- Open Incidents: Ben Krause\n- Open Nonconformities: Ben Krause',
    );
  });
});
