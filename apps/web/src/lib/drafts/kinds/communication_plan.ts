import { rows, suggestedInLanguage } from '../answers';
import { blocks, bullets, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { de } from '../terms';
import type { DraftInput, DraftRecords, DraftTemplate, Language, Row, Wording } from '../types';

// Communication on information security (7.4): what, when, with whom, how, and who does it. The
// table starts with suggested rows the Member keeps or deletes; only what and who are suggested,
// since how an Organization communicates is for the Member to say. The owners named come from
// the records.

/** What and who of each suggested row. A cell the Member leaves as it is drafts in its language. */
const SUGGESTED = {
  incidents: {
    what: { en: 'Incident reports', de: `Gemeldete ${de.incidents}` },
    who: { en: 'The Incident’s owner', de: `Die für den ${de.incident} verantwortliche Person` },
  },
  nonconformities: {
    what: { en: 'Nonconformities and their correction', de: `${de.nonconformities} und wie sie behoben werden` },
    who: { en: 'The Nonconformity’s owner', de: `Die für die ${de.nonconformity} verantwortliche Person` },
  },
  risks: {
    what: { en: 'Results of Risk assessments', de: `Ergebnisse der ${de.riskAssessments}` },
    who: { en: 'The risk owners', de: `Die ${de.riskOwner}` },
  },
  policy: {
    what: { en: 'The information security policy', de: `Die ${de.policy}` },
    who: { en: 'The information security officer', de: de.securityOfficer },
  },
  managementReview: {
    what: { en: 'Results of the management review', de: `Ergebnisse der ${de.managementReview}` },
    who: { en: 'The management', de: `Die ${de.management}` },
  },
} satisfies Record<string, Record<'what' | 'who', Wording>>;

function suggested(): Row[] {
  return Object.entries(SUGGESTED).map(([id, row]) => ({
    suggested: id,
    what: row.what.en,
    when: '',
    withWhom: '',
    how: '',
    who: row.who.en,
  }));
}

const wording = {
  en: {
    title: 'Communication plan',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document sets out what ${organization} communicates about information security, when, with whom, how, and who does it.`,
    organizationMissing: 'the organization’s name',
    communication: 'Communication',
    fields: {
      what: ['What', 'what'],
      when: ['When', 'when'],
      withWhom: ['With whom', 'with whom'],
      how: ['How', 'how'],
      who: ['Who', 'who'],
    },
    communicationMissing: 'what is communicated about information security, when, with whom, how and by whom',
    owners: 'Owners in Isolator',
    ownersText: (asOf: string) => `The owners of risks, Incidents and Nonconformities, as of ${asOf}:`,
    risks: 'Risks',
    incidents: 'Open Incidents',
    nonconformities: 'Open Nonconformities',
  },
  de: {
    title: de.communicationPlan,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument legt fest, was ${organization} zur Informationssicherheit kommuniziert, wann, mit wem, wie und wer es tut.`,
    organizationMissing: `Name der ${de.organization}`,
    communication: 'Kommunikation',
    fields: {
      what: ['Was', 'was'],
      when: ['Wann', 'wann'],
      withWhom: ['Mit wem', 'mit wem'],
      how: ['Wie', 'wie'],
      who: ['Wer', 'wer'],
    },
    communicationMissing: 'was zur Informationssicherheit kommuniziert wird, wann, mit wem, wie und durch wen',
    owners: 'Verantwortliche in Isolator',
    ownersText: (asOf: string) => `Die Verantwortlichen für ${de.risks}, ${de.incidents} und ${de.nonconformities}, Stand ${asOf}:`,
    risks: de.risks,
    incidents: `Offene ${de.incidents}`,
    nonconformities: `Offene ${de.nonconformities}`,
  },
};

type Field = keyof (typeof wording)['en']['fields'];
const FIELDS: readonly Field[] = ['what', 'when', 'withWhom', 'how', 'who'];

function owners(w: (typeof wording)[Language], records: DraftRecords, asOf: string): string[] {
  const names = (ids: string[]) =>
    records.members.filter((member) => ids.includes(member.id)).map((member) => member.name);
  const groups = (
    [
      [w.risks, names(records.risks.map((risk) => risk.ownerId))],
      [w.incidents, names(records.incidents.filter((i) => i.open).map((i) => i.ownerId))],
      [w.nonconformities, names(records.nonconformities.filter((n) => n.open).map((n) => n.ownerId))],
    ] as const
  ).filter(([, list]) => list.length > 0);
  return groups.length
    ? [w.ownersText(asOf), ...bullets(groups.map(([label, list]) => `${label}: ${list.join(', ')}`))]
    : [];
}

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const plan = rows(answers, 'plan').map((row) => suggestedInLanguage(row, SUGGESTED, language));
  const named = owners(w, records, date(language, today));

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.communication),
      ...(plan.length
        ? blocks(plan, FIELDS.map((id) => ({ id, label: w.fields[id][0], missing: w.fields[id][1] })))
        : [gap(w.communicationMissing)]),
    ],
    named.length ? [heading(3, w.owners), ...named] : [],
  ]);
}

export const communicationPlan: DraftTemplate = {
  kind: 'communication_plan',
  needs: ['risks', 'incidents', 'nonconformities'],
  questions: [
    {
      id: 'plan',
      type: 'table',
      label: 'What is communicated',
      hint: 'The rows are suggestions: keep, change or remove them, and fill in when, with whom and how.',
      columns: [
        { id: 'what', type: 'text', label: 'What' },
        { id: 'when', type: 'text', label: 'When' },
        { id: 'withWhom', type: 'text', label: 'With whom' },
        { id: 'how', type: 'text', label: 'How' },
        { id: 'who', type: 'text', label: 'Who' },
      ],
      prefill: suggested,
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
