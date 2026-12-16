import { roleLabels } from '@/lib/members';
import { memberName, rows } from '../answers';
import { blocks, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { ownershipOf, type Ownership } from '../records';
import { de } from '../terms';
import type { DraftInput, DraftRecords, DraftTemplate, Language, Row } from '../types';

// Competence (7.2): what the ISMS roles need, how each person shows it, and the training planned.
// Every Member is listed. One without evidence of competence gets a gap that names them.

const wording = {
  en: {
    title: 'Competence records',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document records the competence the roles in the information security management system (ISMS) of ${organization} need, how each person shows it, and the training planned.`,
    organizationMissing: 'the organization’s name',
    needed: 'Competence needed',
    roleLabel: 'Role',
    roleMissing: 'the role',
    competenceLabel: 'Competence',
    competenceMissing: 'the competence it needs',
    neededMissing: 'the competence each ISMS role needs',
    shown: 'Competence shown',
    shownText: (asOf: string) => `Everyone who works on the ISMS in Isolator, as of ${asOf}:`,
    personLabel: 'Person',
    personMissing: 'who',
    isolatorRole: 'Role in Isolator',
    owns: 'Responsible for',
    owned: {
      risks: 'risks',
      assets: 'assets',
      controls: 'controls',
      suppliers: 'Suppliers',
      incidents: 'Incidents',
      nonconformities: 'Nonconformities',
      documents: 'Documents',
    },
    evidenceLabel: 'Evidence',
    evidenceMissing: (name: string) => `training, certificate or experience that shows the competence of ${name}`,
    evidenceMissingAnyone: 'training, certificate or experience',
    dateLabel: 'Date',
    dateMissing: 'when',
    shownMissing: 'who works on the ISMS, and how each person shows their competence',
    training: 'Planned training',
    trainingLabel: 'Training',
    trainingMissing: 'the training',
    whoLabel: 'Who',
    whoMissing: 'who',
    whenLabel: 'When',
    whenMissing: 'when',
    trainingsMissing: 'the training planned, or that none is planned',
  },
  de: {
    title: de.competenceRecords,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument hält fest, welche ${de.competence} die Rollen im ${de.ismsLong} (${de.isms}) von ${organization} brauchen, wie jede Person sie nachweist und welche ${de.trainings} geplant sind.`,
    organizationMissing: `Name der ${de.organization}`,
    needed: `Erforderliche ${de.competence}`,
    roleLabel: de.role,
    roleMissing: 'die Rolle',
    competenceLabel: de.competence,
    competenceMissing: `die erforderliche ${de.competence}`,
    neededMissing: `welche ${de.competence} jede Rolle im ${de.isms} braucht`,
    shown: `Nachgewiesene ${de.competence}`,
    shownText: (asOf: string) => `Alle, die in Isolator am ${de.isms} arbeiten, Stand ${asOf}:`,
    personLabel: 'Person',
    personMissing: 'wer',
    isolatorRole: 'Rolle in Isolator',
    owns: 'Verantwortlich für',
    owned: {
      risks: de.risks,
      assets: de.assets,
      controls: de.controls,
      suppliers: de.suppliers,
      incidents: de.incidents,
      nonconformities: de.nonconformities,
      documents: de.documents,
    },
    evidenceLabel: 'Nachweis',
    evidenceMissing: (name: string) => `${de.training}, Zertifikat oder Erfahrung als Nachweis der ${de.competence} von ${name}`,
    evidenceMissingAnyone: `${de.training}, Zertifikat oder Erfahrung`,
    dateLabel: 'Datum',
    dateMissing: 'wann',
    shownMissing: `wer am ${de.isms} arbeitet und wie jede Person ihre ${de.competence} nachweist`,
    training: `Geplante ${de.trainings}`,
    trainingLabel: de.training,
    trainingMissing: `die ${de.training}`,
    whoLabel: 'Wer',
    whoMissing: 'wer',
    whenLabel: 'Wann',
    whenMissing: 'wann',
    trainingsMissing: `die geplanten ${de.trainings}, oder dass keine geplant sind`,
  },
};

type Words = (typeof wording)[Language];

function responsibleFor(w: Words, owned: Ownership | undefined): string | undefined {
  if (!owned) return undefined;
  const kinds = (
    [
      ['risks', owned.risks],
      ['assets', [...owned.assets, ...owned.technicalAssets]],
      ['controls', owned.controls],
      ['suppliers', owned.suppliers],
      ['incidents', owned.incidents],
      ['nonconformities', owned.nonconformities],
      ['documents', owned.documents],
    ] as const
  ).flatMap(([kind, items]) => (items.length ? [w.owned[kind]] : []));
  return kinds.join(', ');
}

/** Every Member with their evidence, a gap naming those without, then rows for nobody in particular. */
function shown(w: Words, language: Language, records: DraftRecords, evidence: Row[], asOf: string): string[] {
  const ownership = ownershipOf(records);
  const show = (iso: string) => date(language, iso);
  const members = records.members.flatMap((member) => {
    const own = evidence.filter((row) => row.person === member.id && (row.evidence || row.date));
    const owns = responsibleFor(w, ownership.find((entry) => entry.member.id === member.id));
    return [
      `- ${w.personLabel}: ${member.name}`,
      `  ${w.isolatorRole}: ${roleLabels[member.role]}`,
      ...(owns ? [`  ${w.owns}: ${owns}`] : []),
      ...(own.length
        ? own.flatMap((row) => [
            `  ${w.evidenceLabel}: ${row.evidence || gap(w.evidenceMissing(member.name))}`,
            `  ${w.dateLabel}: ${row.date ? show(row.date) : gap(w.dateMissing)}`,
          ])
        : [`  ${w.evidenceLabel}: ${gap(w.evidenceMissing(member.name))}`]),
    ];
  });
  const others = evidence.filter((row) => !records.members.some((member) => member.id === row.person));
  const rest = blocks(others, [
    { id: 'person', label: w.personLabel, missing: w.personMissing, show: (id) => memberName(records, id) },
    { id: 'evidence', label: w.evidenceLabel, missing: w.evidenceMissingAnyone },
    { id: 'date', label: w.dateLabel, missing: w.dateMissing, show },
  ]);
  if (!members.length && !rest.length) return [gap(w.shownMissing)];
  return [...(members.length ? [w.shownText(asOf)] : []), ...members, ...rest];
}

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const needed = rows(answers, 'needed');
  const training = rows(answers, 'training');

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.needed),
      ...(needed.length
        ? blocks(needed, [
            { id: 'role', label: w.roleLabel, missing: w.roleMissing },
            { id: 'competence', label: w.competenceLabel, missing: w.competenceMissing },
          ])
        : [gap(w.neededMissing)]),
    ],
    [heading(3, w.shown), ...shown(w, language, records, rows(answers, 'evidence'), date(language, today))],
    [
      heading(4, w.training),
      ...(training.length
        ? blocks(training, [
            { id: 'training', label: w.trainingLabel, missing: w.trainingMissing },
            { id: 'who', label: w.whoLabel, missing: w.whoMissing, show: (id) => memberName(records, id) },
            { id: 'when', label: w.whenLabel, missing: w.whenMissing, show: (iso) => date(language, iso) },
          ])
        : [gap(w.trainingsMissing)]),
    ],
  ]);
}

export const competence: DraftTemplate = {
  kind: 'competence',
  needs: ['risks', 'assets', 'soa', 'suppliers', 'incidents', 'nonconformities', 'documents'],
  questions: [
    {
      id: 'needed',
      type: 'table',
      label: 'Competence each role needs',
      hint: 'Such as “Information security officer: ISO 27001 foundation course, knows our systems”.',
      columns: [
        { id: 'role', type: 'text', label: 'Role' },
        { id: 'competence', type: 'text', label: 'Competence' },
      ],
    },
    {
      id: 'evidence',
      type: 'table',
      label: 'How each person shows it',
      hint: 'A training, a certificate or experience, with its date. There is one row for each Member.',
      columns: [
        { id: 'person', type: 'member', label: 'Person' },
        { id: 'evidence', type: 'text', label: 'Training, certificate or experience' },
        { id: 'date', type: 'date', label: 'Date' },
      ],
      prefill: ({ records }): Row[] =>
        records.members.map((member) => ({ person: member.id, evidence: '', date: '' })),
    },
    {
      id: 'training',
      type: 'table',
      label: 'Planned training',
      columns: [
        { id: 'training', type: 'text', label: 'Training' },
        { id: 'who', type: 'member', label: 'Who' },
        { id: 'when', type: 'date', label: 'When' },
      ],
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
