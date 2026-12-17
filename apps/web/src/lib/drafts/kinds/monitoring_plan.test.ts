import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Question, Row } from '../types';
import { draft, records, today } from './fixture';
import { monitoringPlan } from './monitoring_plan';

const question = monitoringPlan.questions[0] as Question;
const suggested = (overrides = {}) =>
  question.prefill?.({ records: { ...records, ...overrides }, today }) as Row[];

const filled = suggested().map((row) => ({
  ...row,
  who: 'm1',
  when: 'Monthly',
  analysedBy: 'The management',
  analysedWhen: 'In the management review',
}));

describe('the monitoring plan draft', () => {
  it('suggests a row for each measure Isolator tracks, with only the measure filled in', () => {
    expect(suggested().map((row) => row.measure)).toEqual([
      'Risks above the acceptance threshold',
      'Overdue Tasks',
      'Evidence that expires soon or has expired',
      'Supplier reviews due or overdue',
      'Open Incidents',
      'Open Nonconformities',
      'Failing checks in server and repository scans',
    ]);
    expect(suggested().every((row) => !row.who && !row.when && !row.analysedBy && !row.analysedWhen)).toBe(true);
  });

  it('suggests failing scan checks only where assets are scanned', () => {
    expect(suggested({ scans: [] }).map((row) => row.measure)).not.toContain(
      'Failing checks in server and repository scans',
    );
  });

  it.each(['en', 'de'] as const)('in %s, has every measure and no gaps when every cell is filled', (language) => {
    expect(countGaps(draft(monitoringPlan, language, { measures: filled }))).toBe(0);
  });

  it('says where in Isolator each tracked measure is read, and who takes it', () => {
    expect(draft(monitoringPlan, 'en', { measures: filled })).toContain(
      '- Measure: Overdue Tasks\n  Read in: Isolator, the “Tasks” page\n  Who measures: Anna Weber\n  How often: Monthly\n  Who analyses: The management\n  When analysed: In the management review',
    );
  });

  it('writes a suggested measure in German, but keeps what the Member typed', () => {
    const changed = filled.map((row, index) => (index === 1 ? { ...row, measure: 'Tasks past their date' } : row));
    const content = draft(monitoringPlan, 'de', { measures: changed });
    expect(content).toContain('- Messgröße: Risiken über der Akzeptanzschwelle\n  Quelle: Isolator, Seite „Risks“');
    expect(content).toContain('- Messgröße: Tasks past their date\n  Wer misst: Anna Weber');
  });

  it('names the page in Isolator only while the suggested measure is kept', () => {
    const changed = filled.map((row, index) => (index === 1 ? { ...row, measure: 'Phishing test click rate' } : row));
    const content = draft(monitoringPlan, 'en', { measures: changed });
    expect(content).toContain('- Measure: Phishing test click rate\n  Who measures: Anna Weber');
    expect(content).not.toContain('the “Tasks” page');
    expect(content).toContain('- Measure: Risks above the acceptance threshold\n  Read in: Isolator, the “Risks” page');
    expect(draft(monitoringPlan, 'de', { measures: filled })).toContain(
      '- Messgröße: Überfällige Aufgaben\n  Quelle: Isolator, Seite „Tasks“',
    );
  });

  it('leaves out a suggested row the Member emptied, and marks a measure they cleared', () => {
    const emptied = filled.map((row, index) =>
      index === 1 ? { ...row, measure: '', who: '', when: '', analysedBy: '', analysedWhen: '' } : row,
    );
    expect(draft(monitoringPlan, 'de', { measures: emptied })).not.toContain('Überfällige Aufgaben');
    const cleared = filled.map((row, index) => (index === 1 ? { ...row, measure: '' } : row));
    expect(draft(monitoringPlan, 'de', { measures: cleared })).toContain(
      '- Messgröße: [[TODO: die Messgröße]]\n  Quelle: Isolator, Seite „Tasks“',
    );
  });

  it('takes further measures the Member adds, with no source in Isolator', () => {
    const own = { measure: 'Phishing test click rate', who: 'm2', when: 'Quarterly', analysedBy: 'ISO', analysedWhen: 'Quarterly' };
    const content = draft(monitoringPlan, 'en', { measures: [...filled, own] });
    expect(content).toContain(
      '- Measure: Phishing test click rate\n  Who measures: Ben Krause\n  How often: Quarterly',
    );
  });

  it('marks the empty cells of a suggested row, and the whole plan when it has no rows', () => {
    const content = draft(monitoringPlan, 'en', { measures: [suggested()[0]] });
    expect(content).toContain(
      '- Measure: Risks above the acceptance threshold\n  Read in: Isolator, the “Risks” page\n  Who measures: [[TODO: who]]\n  How often: [[TODO: how often]]\n  Who analyses: [[TODO: who]]\n  When analysed: [[TODO: when]]',
    );
    expect(draft(monitoringPlan, 'de', {})).toContain(
      '[[TODO: was gemessen wird, wer misst und wie oft, und wer die Ergebnisse wann auswertet]]',
    );
  });
});
