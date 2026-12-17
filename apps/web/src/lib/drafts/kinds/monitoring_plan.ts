import { memberName, rows, suggestedInLanguage } from '../answers';
import { compose, heading } from '../format';
import { gap } from '../gaps';
import { de } from '../terms';
import type { DraftInput, DraftRecords, DraftTemplate, Language, Row, Wording } from '../types';

// Monitoring and measurement (9.1): what is measured, who takes each measure and how often, and who
// analyses the results and when. The table starts with what Isolator already tracks, each with the
// page it is read on; the Member says who and when, and adds measures of their own.

interface Tracked {
  measure: Wording;
  /** The page in Isolator, by its name in the interface, which is English. */
  page: string;
}

const TRACKED = {
  risksAboveThreshold: {
    measure: { en: 'Risks above the acceptance threshold', de: `${de.risks} über der ${de.acceptanceThreshold}` },
    page: 'Risks',
  },
  overdueTasks: { measure: { en: 'Overdue Tasks', de: `Überfällige ${de.tasks}` }, page: 'Tasks' },
  evidence: {
    measure: { en: 'Evidence that expires soon or has expired', de: `Bald ablaufende und abgelaufene ${de.evidence}` },
    page: 'Evidence',
  },
  supplierReviews: {
    measure: { en: 'Supplier reviews due or overdue', de: `Fällige und überfällige ${de.supplierReviews}` },
    page: 'Suppliers',
  },
  openIncidents: { measure: { en: 'Open Incidents', de: `Offene ${de.incidents}` }, page: 'Incidents' },
  openNonconformities: {
    measure: { en: 'Open Nonconformities', de: `Offene ${de.nonconformities}` },
    page: 'Nonconformities',
  },
  failingChecks: {
    measure: {
      en: 'Failing checks in server and repository scans',
      de: 'Fehlgeschlagene Prüfungen in den Scans von Servern und Repositorys',
    },
    page: 'Assets',
  },
} satisfies Record<string, Tracked>;

type TrackedId = keyof typeof TRACKED;

/** The measure of each suggestion, which drafts in the draft's language while the Member leaves it. */
const SUGGESTED = Object.fromEntries(Object.entries(TRACKED).map(([id, { measure }]) => [id, { measure }]));

function suggested(records: DraftRecords): Row[] {
  const ids = (Object.keys(TRACKED) as TrackedId[]).filter(
    (id) => id !== 'failingChecks' || records.scans.length > 0,
  );
  // `suggested` isn't a column: the dialog keeps it as the Member edits the row.
  return ids.map((id) => ({
    suggested: id,
    measure: TRACKED[id].measure.en,
    who: '',
    when: '',
    analysedBy: '',
    analysedWhen: '',
  }));
}

const wording = {
  en: {
    title: 'Monitoring and measurement plan',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document sets out what ${organization} measures about information security, who takes each measure and how often, and who analyses the results and when.`,
    organizationMissing: 'the organization’s name',
    measures: 'Measures',
    measure: 'Measure',
    measureMissing: 'the measure',
    readIn: 'Read in',
    page: (page: string) => `Isolator, the “${page}” page`,
    who: 'Who measures',
    when: 'How often',
    analysedBy: 'Who analyses',
    analysedWhen: 'When analysed',
    whoMissing: 'who',
    whenMissing: 'how often',
    analysedWhenMissing: 'when',
    measuresMissing: 'what is measured, who measures it and how often, and who analyses the results and when',
  },
  de: {
    title: de.monitoringPlan,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument legt fest, was ${organization} zur Informationssicherheit misst, wer jede ${de.measure} erhebt und wie oft, und wer die Ergebnisse wann auswertet.`,
    organizationMissing: `Name der ${de.organization}`,
    measures: de.measures,
    measure: de.measure,
    measureMissing: `die ${de.measure}`,
    readIn: 'Quelle',
    page: (page: string) => `Isolator, Seite „${page}“`,
    who: 'Wer misst',
    when: 'Wie oft',
    analysedBy: 'Wer auswertet',
    analysedWhen: 'Wann ausgewertet',
    whoMissing: 'wer',
    whenMissing: 'wie oft',
    analysedWhenMissing: 'wann',
    measuresMissing: 'was gemessen wird, wer misst und wie oft, und wer die Ergebnisse wann auswertet',
  },
};

const isTracked = (id: string | undefined): id is TrackedId => id !== undefined && id in TRACKED;

function measureBlock(w: (typeof wording)[Language], language: Language, records: DraftRecords, row: Row) {
  const tracked = isTracked(row.suggested) ? TRACKED[row.suggested] : undefined;
  // The page is where the suggested measure is read: one the Member changed may be read elsewhere.
  const source = tracked && (!row.measure || row.measure === tracked.measure.en) ? tracked : undefined;
  const { measure } = suggestedInLanguage(row, SUGGESTED, language);
  const cell = (value: string | undefined, missing: string) => value || gap(missing);
  return [
    `- ${w.measure}: ${cell(measure, w.measureMissing)}`,
    ...(source ? [`  ${w.readIn}: ${w.page(source.page)}`] : []),
    `  ${w.who}: ${cell(memberName(records, row.who), w.whoMissing)}`,
    `  ${w.when}: ${cell(row.when, w.whenMissing)}`,
    `  ${w.analysedBy}: ${cell(row.analysedBy, w.whoMissing)}`,
    `  ${w.analysedWhen}: ${cell(row.analysedWhen, w.analysedWhenMissing)}`,
  ];
}

function write(language: Language, { records, answers }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const measures = rows(answers, 'measures');

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.measures),
      ...(measures.length
        ? measures.flatMap((row) => measureBlock(w, language, records, row))
        : [gap(w.measuresMissing)]),
    ],
  ]);
}

export const monitoringPlan: DraftTemplate = {
  kind: 'monitoring_plan',
  needs: ['scans'],
  questions: [
    {
      id: 'measures',
      type: 'table',
      label: 'What is measured',
      hint: 'The rows are what Isolator already tracks: keep, change or remove them, say who and when, and add your own measures.',
      columns: [
        { id: 'measure', type: 'text', label: 'Measure' },
        { id: 'who', type: 'member', label: 'Who measures' },
        { id: 'when', type: 'text', label: 'How often' },
        { id: 'analysedBy', type: 'text', label: 'Who analyses the results' },
        { id: 'analysedWhen', type: 'text', label: 'When analysed' },
      ],
      prefill: ({ records }) => suggested(records),
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
