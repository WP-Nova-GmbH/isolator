import { describe, expect, it } from 'vitest';
import { prefilledAnswers } from './answers';
import { answersFromChat } from './answers-from-chat';
import { writeDraft } from './index';
import { auditProgramme } from './kinds/audit_programme';
import { communicationPlan } from './kinds/communication_plan';
import { records, today } from './kinds/fixture';
import { internalAuditReport } from './kinds/internal_audit_report';
import { monitoringPlan } from './kinds/monitoring_plan';
import { resourcePlan } from './kinds/resource_plan';
import { scope } from './kinds/scope';
import type { Answers, DraftTemplate, Question, Row } from './types';

const option = (value: string) => ({ value, label: value, wording: { en: value, de: value } });

const questions: Question[] = [
  { id: 'activities', type: 'longText', label: 'What does the Organization do?' },
  { id: 'name', type: 'text', label: 'Name' },
  { id: 'since', type: 'date', label: 'Since' },
  { id: 'lead', type: 'member', label: 'Lead' },
  { id: 'sites', type: 'lines', label: 'Sites' },
  { id: 'cadence', type: 'choice', label: 'Cadence', options: [option('yearly'), option('quarterly')] },
  { id: 'climate', type: 'yesNo', label: 'Climate' },
  {
    id: 'planned',
    type: 'table',
    label: 'Planned',
    columns: [
      { id: 'date', type: 'date', label: 'Date' },
      { id: 'area', type: 'text', label: 'Area' },
      { id: 'auditor', type: 'member', label: 'Auditor' },
      { id: 'kind', type: 'choice', label: 'Kind', options: [option('internal')] },
    ],
  },
];

const check = (value: unknown) => answersFromChat(questions, value, records);

describe('answers from a chat', () => {
  it('keeps every answer that fits its question and the records, trimmed', () => {
    expect(
      check({
        activities: ' We sell bikes online. ',
        name: 'Acme',
        since: '2026-02-28',
        lead: 'm1',
        sites: [' Berlin office ', '', 'AWS eu-central-1'],
        cadence: 'quarterly',
        climate: false,
        planned: [{ date: '2027-03-10', area: ' Backups ', auditor: 'm2', kind: 'internal' }],
      }),
    ).toEqual({
      activities: 'We sell bikes online.',
      name: 'Acme',
      since: '2026-02-28',
      lead: 'm1',
      sites: ['Berlin office', 'AWS eu-central-1'],
      cadence: 'quarterly',
      climate: false,
      planned: [{ date: '2027-03-10', area: 'Backups', auditor: 'm2', kind: 'internal' }],
    });
  });

  it('drops what Claude left open or got wrong, so the draft shows a gap there', () => {
    expect(
      check({
        activities: '   ',
        name: null,
        since: '2026-02-30',
        lead: 'm99',
        sites: 'Berlin office',
        cadence: 'monthly',
        climate: 'no',
        planned: 'one audit',
        invented: 'An answer to a question nobody asked',
      }),
    ).toEqual({});
    expect(check({ since: '28.02.2026' })).toEqual({});
    expect(check(null)).toEqual({});
    expect(check('answers')).toEqual({});
  });

  it('keeps a table row’s own columns only, empties cells that don’t fit, and drops empty rows', () => {
    expect(
      check({
        planned: [
          { date: 'soon', area: 'Backups', auditor: 'm99', kind: 'external', extra: 'x' },
          { date: '', area: ' ', auditor: '', kind: '' },
          'not a row',
        ],
      }),
    ).toEqual({ planned: [{ date: '', area: 'Backups', auditor: '', kind: '' }] });
    expect(check({ planned: [{ date: '', area: '', auditor: '', kind: '' }] })).toEqual({ planned: [] });
  });

  it('keeps a list or table Claude gave empty, so the draft doesn’t bring back what was prefilled', () => {
    expect(check({ sites: [], planned: [] })).toEqual({ sites: [], planned: [] });

    // The Member said this internal audit found nothing: the Nonconformity prefilled as a finding goes.
    const prefilled = prefilledAnswers(internalAuditReport.questions, { records, today });
    expect(JSON.stringify(prefilled.findings)).toContain('NC-001');
    const fromChat = answersFromChat(internalAuditReport.questions, { findings: [] }, records, prefilled);
    const draft = writeDraft(internalAuditReport, 'en', { records, today, answers: { ...prefilled, ...fromChat } });
    expect(draft).toEqual(writeDraft(internalAuditReport, 'en', { records, today, answers: { ...prefilled, findings: [] } }));
    expect(draft.content).not.toContain('NC-001');
  });

  it('keeps line breaks out of one-line answers and cells, and splits a list entry on them', () => {
    expect(
      check({
        activities: 'We sell bikes.\nAnd repair them.',
        name: 'Acme\r\n GmbH',
        lead: ' m1 ',
        sites: ['Berlin office\nHamburg'],
        planned: [{ area: 'Backups\nand restores' }],
      }),
    ).toEqual({
      activities: 'We sell bikes.\nAnd repair them.',
      name: 'Acme GmbH',
      lead: 'm1',
      sites: ['Berlin office', 'Hamburg'],
      planned: [{ date: '', area: 'Backups and restores', auditor: '', kind: '' }],
    });
  });

  it('drops malformed dates, though they would parse', () => {
    expect(check({ since: '2026-2-3' })).toEqual({});
    expect(check({ since: '2026-02-28T10:00' })).toEqual({});
    expect(check({ planned: [{ date: '2026-02-28T10:00', area: 'Backups' }] })).toEqual({
      planned: [{ date: '', area: 'Backups', auditor: '', kind: '' }],
    });
  });

  it('keeps the suggestion a table row started from, and only one the table was prefilled with', () => {
    const prefilled = { planned: [{ suggested: 'backups', date: '', area: 'Backups', auditor: '', kind: '' }] };
    const rows = [
      { suggested: 'backups', area: 'Backups' },
      { suggested: 'made-up', area: 'Access' },
      { suggested: 'backups', area: '' },
      { area: 'Suppliers' },
    ];
    expect(answersFromChat(questions, { planned: rows }, records, prefilled)).toEqual({
      planned: [
        { suggested: 'backups', date: '', area: 'Backups', auditor: '', kind: '' },
        { date: '', area: 'Access', auditor: '', kind: '' },
        { date: '', area: 'Suppliers', auditor: '', kind: '' },
      ],
    });
    expect(check({ planned: rows.slice(0, 1) })).toEqual({ planned: [{ date: '', area: 'Backups', auditor: '', kind: '' }] });
  });

  it('gives the same draft as the questionnaire for the same answers', () => {
    // The suggested rows a plan was prefilled with, kept with some cells filled, and one the Member added.
    const plan = (template: DraftTemplate, table: string, filled: Row, added: Row): [DraftTemplate, Answers] => {
      const suggested = prefilledAnswers(template.questions, { records, today })[table] as Row[];
      return [template, { [table]: [...suggested.map((row) => ({ ...row, ...filled })), added] }];
    };
    const cases: [DraftTemplate, Answers][] = [
      plan(
        monitoringPlan,
        'measures',
        { who: 'm2', when: 'Monthly', analysedBy: 'The management', analysedWhen: 'At the management review' },
        { measure: 'Phishing reports', who: 'm1', when: 'Monthly', analysedBy: '', analysedWhen: '' },
      ),
      plan(
        communicationPlan,
        'plan',
        { when: 'Yearly', withWhom: 'All staff', how: 'In the all-hands' },
        { what: 'Incidents', when: 'Right away', withWhom: 'Customers', how: 'By email', who: 'Support' },
      ),
      plan(resourcePlan, 'time', { person: 'm1', time: 'One day a week' }, { role: 'Auditor', person: 'm3', time: 'Ten days a year' }),
      [
        scope,
        {
          legalEntities: ['Acme GmbH', 'Acme Services GmbH'],
          sites: ['Berlin office', 'AWS eu-central-1'],
          units: ['Software development', 'Customer support'],
          hasExclusions: true,
          exclusions: [{ exclusion: 'Payroll', reason: 'Run by our tax adviser outside our premises' }],
        },
      ],
      [
        auditProgramme,
        {
          frequency: 'yearly',
          planned: [
            { date: '2027-03-10', area: 'Access control and backups', auditor: 'm3' },
            { date: '2027-09-15', area: 'Suppliers and incidents', auditor: 'm1' },
          ],
          criteria: 'ISO/IEC 27001, our Statement of Applicability and our own policies.',
          objectivity: 'No one audits their own work.',
          recipients: ['The management', 'The owners of the areas audited'],
        },
      ],
    ];
    for (const [template, answers] of cases) {
      // As it comes back from the API: JSON, with the questions nobody settled as null.
      const fromClaude = JSON.parse(
        JSON.stringify({ ...Object.fromEntries(template.questions.map((question) => [question.id, null])), ...answers }),
      );
      for (const language of ['en', 'de'] as const) {
        const prefilled = prefilledAnswers(template.questions, { records, today });
        const fromChat = answersFromChat(template.questions, fromClaude, records, prefilled);
        expect(writeDraft(template, language, { records, today, answers: fromChat })).toEqual(
          writeDraft(template, language, { records, today, answers }),
        );
      }
    }
  });
});
