import { memberName, rows } from '../answers';
import { blocks, bullets, compose, date, heading, suggestion } from '../format';
import { gap } from '../gaps';
import { de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// Information security objectives (6.2). The objectives come only from the Member. Risks above
// the threshold and open Nonconformities are offered as candidates to keep or delete, never turned
// into objectives.

const wording = {
  en: {
    title: 'Information security objectives',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document sets the information security objectives of ${organization}: what it wants to achieve, how that is measured, who is responsible, by when, and with what. The objectives follow from the information security policy.`,
    organizationMissing: 'the organization’s name',
    objectives: 'Objectives',
    objectivesMissing: 'the information security objectives',
    fields: {
      objective: ['Objective', 'the objective'],
      measure: ['Measure', 'how it is measured'],
      target: ['Target', 'the target'],
      owner: ['Owner', 'who is responsible'],
      due: ['Due', 'by when'],
      resources: ['Resources', 'what it needs'],
      evaluation: ['How it is evaluated', 'how the result is evaluated'],
    },
    candidates: 'Candidates from your records',
    candidatesText: (asOf: string) =>
      suggestion('en', `as of ${asOf}, these records may call for an objective.`),
    risks: 'Risks above the acceptance threshold:',
    nonconformities: 'Open Nonconformities:',
  },
  de: {
    title: de.objectives,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument legt die ${de.objectives} von ${organization} fest: was erreicht werden soll, wie es gemessen wird, wer verantwortlich ist, bis wann und mit welchen Mitteln. Die ${de.objectivesShort} ergeben sich aus der ${de.policy}.`,
    organizationMissing: `Name der ${de.organization}`,
    objectives: de.objectivesShort,
    objectivesMissing: `die ${de.objectives}`,
    fields: {
      objective: [de.objective, `das ${de.objective}`],
      measure: [de.measure, 'wie es gemessen wird'],
      target: ['Zielwert', 'der Zielwert'],
      owner: [de.owner, 'wer verantwortlich ist'],
      due: ['Fällig', 'bis wann'],
      resources: ['Ressourcen', 'was dafür gebraucht wird'],
      evaluation: ['Bewertung', 'wie das Ergebnis bewertet wird'],
    },
    candidates: 'Vorschläge aus den Aufzeichnungen',
    candidatesText: (asOf: string) =>
      suggestion('de', `Stand ${asOf} könnten diese Aufzeichnungen ein ${de.objective} nahelegen.`),
    risks: `${de.risks} über der ${de.acceptanceThreshold}:`,
    nonconformities: `Offene ${de.nonconformities}:`,
  },
};

type Field = keyof (typeof wording)['en']['fields'];
const FIELDS: readonly Field[] = ['objective', 'measure', 'target', 'owner', 'due', 'resources', 'evaluation'];

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const objectives = rows(answers, 'objectives');
  const show: Partial<Record<Field, (value: string) => string | undefined>> = {
    owner: (id) => memberName(records, id),
    due: (iso) => date(language, iso),
  };

  const risks = records.risks.filter((risk) => risk.aboveThreshold);
  const nonconformities = records.nonconformities.filter((nonconformity) => nonconformity.open);
  const candidates = [
    ...(risks.length ? [w.risks, ...bullets(risks.map((risk) => `${risk.ref} ${risk.title}`))] : []),
    ...(risks.length && nonconformities.length ? [''] : []),
    ...(nonconformities.length
      ? [w.nonconformities, ...bullets(nonconformities.map((nc) => `${nc.ref} ${nc.title}`))]
      : []),
  ];

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.objectives),
      ...(objectives.length
        ? blocks(
            objectives,
            FIELDS.map((id) => ({ id, label: w.fields[id][0], missing: w.fields[id][1], show: show[id] })),
          )
        : [gap(w.objectivesMissing)]),
    ],
    candidates.length
      ? [heading(3, w.candidates), w.candidatesText(date(language, today)), '', ...candidates]
      : [],
  ]);
}

export const objectives: DraftTemplate = {
  kind: 'objectives',
  needs: ['risks', 'nonconformities'],
  questions: [
    {
      id: 'objectives',
      type: 'table',
      label: 'Objectives',
      hint: 'Each objective with how it is measured and its target, such as “Staff spot phishing”, “Share of staff who report the test mail”, “80 %”.',
      columns: [
        { id: 'objective', type: 'text', label: 'Objective' },
        { id: 'measure', type: 'text', label: 'Measure' },
        { id: 'target', type: 'text', label: 'Target' },
        { id: 'owner', type: 'member', label: 'Owner' },
        { id: 'due', type: 'date', label: 'Due' },
        { id: 'resources', type: 'text', label: 'Resources' },
        { id: 'evaluation', type: 'text', label: 'How it is evaluated' },
      ],
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
