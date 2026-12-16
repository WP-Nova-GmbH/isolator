import { roleLabels } from '@/lib/members';
import { lines, memberName, rows, text } from '../answers';
import { blocks, bullets, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { membersByRole, ownershipOf, type Ownership } from '../records';
import { de } from '../terms';
import type { DraftInput, DraftTemplate, Language, Row } from '../types';

// The resources the ISMS gets (7.1): people and their time, budget, tools and outside support.
// The time table starts with the information security officer and every Member who owns
// something. A budget is never suggested: without an answer it is a gap.

/** What a Member owns, in the dialog's English: "Owner of risks, Suppliers". */
function ownerRole(owned: Ownership): string {
  const kinds = (
    [
      ['risks', owned.risks],
      ['assets', [...owned.assets, ...owned.technicalAssets]],
      ['controls', owned.controls],
      ['Suppliers', owned.suppliers],
      ['Incidents', owned.incidents],
      ['Nonconformities', owned.nonconformities],
      ['Documents', owned.documents],
    ] as const
  ).flatMap(([kind, items]) => (items.length ? [kind] : []));
  return `Owner of ${kinds.join(', ')}`;
}

const wording = {
  en: {
    title: 'Resource plan',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document sets out the resources ${organization} provides for its information security management system (ISMS): people and their time, budget, tools and outside support.`,
    organizationMissing: 'the organization’s name',
    people: 'People and time',
    roleLabel: 'Role',
    roleMissing: 'the role',
    personLabel: 'Person',
    personMissing: 'who',
    timeLabel: 'Time',
    timeMissing: 'how much time',
    peopleMissing: 'who works on the ISMS, and how much time they have for it',
    members: (asOf: string) => `Members in Isolator, as of ${asOf}:`,
    budget: 'Budget',
    budgetMissing: 'the budget for the ISMS',
    tools: 'Tools',
    toolsMissing: 'the tools the ISMS uses',
    support: 'Outside support',
    supportMissing: 'outside support, or that there is none',
  },
  de: {
    title: de.resourcePlan,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument legt fest, welche Ressourcen ${organization} für das ${de.ismsLong} (${de.isms}) bereitstellt: Personen und ihre Zeit, Budget, Werkzeuge und Unterstützung von außen.`,
    organizationMissing: `Name der ${de.organization}`,
    people: 'Personen und Zeit',
    roleLabel: de.role,
    roleMissing: 'die Rolle',
    personLabel: 'Person',
    personMissing: 'wer',
    timeLabel: 'Zeit',
    timeMissing: 'wie viel Zeit',
    peopleMissing: `wer am ${de.isms} arbeitet und wie viel Zeit dafür zur Verfügung steht`,
    members: (asOf: string) => `${de.members} in Isolator, Stand ${asOf}:`,
    budget: 'Budget',
    budgetMissing: `das Budget für das ${de.isms}`,
    tools: 'Werkzeuge',
    toolsMissing: `die Werkzeuge, die das ${de.isms} nutzt`,
    support: 'Unterstützung von außen',
    supportMissing: 'Unterstützung von außen, oder dass es keine gibt',
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const time = rows(answers, 'time');
  const byRole = membersByRole(records);
  const list = (items: string[], missing: string) => (items.length ? bullets(items) : [gap(missing)]);

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.people),
      ...(time.length
        ? blocks(time, [
            { id: 'role', label: w.roleLabel, missing: w.roleMissing },
            { id: 'person', label: w.personLabel, missing: w.personMissing, show: (id) => memberName(records, id) },
            { id: 'time', label: w.timeLabel, missing: w.timeMissing },
          ])
        : [gap(w.peopleMissing)]),
      ...(byRole.length
        ? [
            '',
            w.members(date(language, today)),
            ...bullets(byRole.map(({ role, members }) => `${roleLabels[role]}: ${members.map((m) => m.name).join(', ')}`)),
          ]
        : []),
    ],
    [heading(3, w.budget), text(answers, 'budget') ?? gap(w.budgetMissing)],
    [heading(4, w.tools), ...list(lines(answers, 'tools'), w.toolsMissing)],
    [heading(5, w.support), ...list(lines(answers, 'support'), w.supportMissing)],
  ]);
}

export const resourcePlan: DraftTemplate = {
  kind: 'resource_plan',
  needs: ['risks', 'assets', 'soa', 'suppliers', 'incidents', 'nonconformities', 'documents'],
  questions: [
    {
      id: 'time',
      type: 'table',
      label: 'Time for ISMS roles',
      hint: 'Who has how much time for the ISMS, such as “4 hours a week”. It starts with the information security officer and everyone who owns records in Isolator.',
      columns: [
        { id: 'role', type: 'text', label: 'Role' },
        { id: 'person', type: 'member', label: 'Person' },
        { id: 'time', type: 'text', label: 'Time' },
      ],
      prefill: ({ records }): Row[] => [
        { role: 'Information security officer', person: '', time: '' },
        ...ownershipOf(records).map((owned) => ({ role: ownerRole(owned), person: owned.member.id, time: '' })),
      ],
    },
    {
      id: 'budget',
      type: 'text',
      label: 'Budget for the ISMS',
      hint: 'Such as “€ 8,000 a year, approved by the management”.',
    },
    {
      id: 'tools',
      type: 'lines',
      label: 'Tools',
      hint: 'One per line.',
      prefill: () => ['Isolator'],
    },
    {
      id: 'support',
      type: 'lines',
      label: 'Outside support',
      hint: 'One per line, such as a consultant or an IT service provider. Write “None” if there is none.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
