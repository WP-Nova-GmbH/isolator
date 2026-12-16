import { describe, expect, it } from 'vitest';
import { answersFromChat } from './answers-from-chat';
import { writeDraft } from './index';
import { auditProgramme } from './kinds/audit_programme';
import { records, today } from './kinds/fixture';
import { scope } from './kinds/scope';
import type { Answers, Question } from './types';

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
    expect(check({ planned: [{ date: '', area: '', auditor: '', kind: '' }] })).toEqual({});
  });

  it('gives the same draft as the questionnaire for the same answers', () => {
    const cases: [typeof scope, Answers][] = [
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
        expect(writeDraft(template, language, { records, today, answers: answersFromChat(template.questions, fromClaude, records) })).toEqual(
          writeDraft(template, language, { records, today, answers }),
        );
      }
    }
  });
});
