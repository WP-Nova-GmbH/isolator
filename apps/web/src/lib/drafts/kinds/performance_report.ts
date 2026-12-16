import { text } from '../answers';
import { asOfTodayLines, countedLines } from '../figures';
import { compose, date, heading } from '../format';
import { gap } from '../gaps';
import { defaultPeriod, periodFigures, type Period } from '../period';
import { de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// Performance (9.1): the figures of a period the Member chooses, 12 months by default. What
// Isolator dates is counted for the period; the rest has no history, so it is taken as it stood on
// the drafting day, and the report says which is which. The conclusion is the Member's.

const wording = {
  en: {
    title: 'Performance report',
    purpose: 'Purpose',
    purposeText: (organization: string, from: string, to: string) =>
      `This report sums up how the information security management system (ISMS) of ${organization} did from ${from} to ${to}, from its records in Isolator.`,
    organizationMissing: 'the organization’s name',
    fromMissing: 'from when',
    toMissing: 'until when',
    basis: 'Basis',
    basisText: (today: string) =>
      `Drafted on ${today}. The figures under 3 are counted for the period, by the dates the records carry. Isolator keeps no history of the figures under 4, so they are as they stood on ${today}.`,
    counted: 'In the period',
    periodMissing: 'the period to count the figures for',
    periodReversed: 'a period that starts before it ends',
    asOf: (today: string) => `As of ${today}`,
    conclusion: 'Conclusion',
    conclusionMissing: 'what the figures show, and what follows from them',
  },
  de: {
    title: de.performanceReport,
    purpose: 'Zweck',
    purposeText: (organization: string, from: string, to: string) =>
      `Dieser Bericht fasst zusammen, wie sich das ${de.ismsLong} (${de.isms}) von ${organization} vom ${from} bis zum ${to} entwickelt hat, nach den Aufzeichnungen in Isolator.`,
    organizationMissing: `Name der ${de.organization}`,
    fromMissing: 'von wann',
    toMissing: 'bis wann',
    basis: 'Grundlage',
    basisText: (today: string) =>
      `Erstellt am ${today}. Die Zahlen unter 3 sind für den ${de.reportingPeriod} gezählt, nach den Daten der Aufzeichnungen. Für die Zahlen unter 4 führt Isolator keinen Verlauf; sie geben den Stand vom ${today} wieder.`,
    counted: `Im ${de.reportingPeriod}`,
    periodMissing: `der ${de.reportingPeriod}, für den gezählt wird`,
    periodReversed: 'ein Zeitraum, der vor seinem Ende beginnt',
    asOf: (today: string) => `Stand ${today}`,
    conclusion: 'Fazit',
    conclusionMissing: 'was die Zahlen zeigen und was daraus folgt',
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const day = (iso: string) => date(language, iso);
  const organization = records.organizationName || gap(w.organizationMissing);
  const from = text(answers, 'from');
  const to = text(answers, 'to');
  const period: Period | undefined = from && to && from <= to ? { from, to } : undefined;
  const figures = periodFigures(records, period ?? { from: today, to: today }, today);
  const conclusion = text(answers, 'conclusion');

  return compose([
    [
      heading(1, w.purpose),
      w.purposeText(organization, from ? day(from) : gap(w.fromMissing), to ? day(to) : gap(w.toMissing)),
    ],
    [heading(2, w.basis), w.basisText(day(today))],
    [
      heading(3, w.counted),
      ...(period
        ? countedLines(language, figures)
        : [gap(from && to ? w.periodReversed : w.periodMissing)]),
    ],
    [heading(4, w.asOf(day(today))), ...asOfTodayLines(language, records, figures)],
    [heading(5, w.conclusion), conclusion ?? gap(w.conclusionMissing)],
  ]);
}

export const performanceReport: DraftTemplate = {
  kind: 'performance_report',
  needs: [
    'risks',
    'riskAssessments',
    'tasks',
    'incidents',
    'nonconformities',
    'supplierReviews',
    'evidence',
    'soa',
    // The scans come with the assets.
    'assets',
  ],
  questions: [
    {
      id: 'from',
      type: 'date',
      label: 'Period from',
      hint: 'Figures with a date are counted for the period. The rest are taken as they stand today.',
      prefill: ({ today }) => defaultPeriod(today).from,
    },
    { id: 'to', type: 'date', label: 'Period to', prefill: ({ today }) => defaultPeriod(today).to },
    {
      id: 'conclusion',
      type: 'longText',
      label: 'Conclusion',
      hint: 'What the figures show, and what follows from them. Leave it empty to write it once you have read the figures in the draft.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
