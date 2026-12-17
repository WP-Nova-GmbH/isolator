import { lines, text } from '../answers';
import { asOfTodayLines, countedLines, nonconformityLines, taskState } from '../figures';
import { bullets, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { defaultPeriod, periodFigures, periodOf } from '../period';
import { documentOf, documentsByDate } from '../records';
import { de } from '../terms';
import type { DraftDocument, DraftInput, DraftTemplate, Language } from '../types';

// The management review (9.3). Its inputs come from the records: the previous review, the figures
// of the period and as of today, Nonconformities with their corrective actions, the latest audit
// report, the objectives and open risk treatment. What no record holds is asked. The decisions on
// improvements, changes and resources are always gaps: management fills them in once decided.

const wording = {
  en: {
    title: 'Management review',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document records how the management of ${organization} reviewed its information security management system (ISMS): what was reviewed, and what was decided.`,
    organizationMissing: 'the organization’s name',
    review: 'The review',
    dateLabel: 'Date',
    dateMissing: 'when',
    periodLabel: 'Period reviewed',
    periodText: (from: string, to: string) => `${from} to ${to}`,
    periodMissing: 'the period reviewed',
    fromMissing: 'the start of the period',
    toMissing: 'the end of the period',
    periodReversed: 'a period that starts before it ends',
    participantsLabel: 'Participants',
    participantsMissing: 'who took part',
    basisText: (today: string) =>
      `Drafted on ${today}. The figures under 5 are counted for the period reviewed. Isolator keeps no history of the figures under 6, so they are as they stood on ${today}.`,
    previous: 'The previous review',
    previousText: (title: string, dated: string) => `The previous management review is ${title}${dated}.`,
    previousMissing: 'what came of the decisions of the previous review',
    firstMissing: 'what came of the decisions of the previous review, or that this is the first',
    changes: 'Changes and feedback',
    contextLabel: 'Changes in context',
    contextMissing: 'what has changed inside and outside the organization, and in what others require of it',
    feedbackLabel: 'Feedback from interested parties',
    feedbackMissing: 'feedback from interested parties',
    counted: 'In the period reviewed',
    asOf: (today: string) => `As of ${today}`,
    nonconformities: 'Nonconformities and corrective actions',
    nonconformitiesNone: 'No Nonconformity was open, found or closed in the period reviewed.',
    nonconformitiesNoneOpen: 'No Nonconformity is open.',
    audits: 'Internal audits',
    auditText: (title: string, dated: string) => `The latest internal audit report is ${title}${dated}.`,
    auditMissing: 'the results of the latest internal audit',
    objectives: 'Objectives',
    objectivesText: (title: string) => `The objectives are set out in ${title}.`,
    objectivesDocumentMissing: 'the Document with the information security objectives',
    objectivesMissing: 'how far the objectives were met',
    treatment: 'Risk treatment',
    treatmentText: 'Open Tasks to treat risks:',
    treatmentNone: 'Open Tasks to treat risks: none',
    decisions: 'Decisions',
    improvements: 'Improvements',
    improvementsMissing: 'what management decided on improvements',
    ismsChanges: 'Changes to the ISMS',
    ismsChangesMissing: 'what management decided on changes to the ISMS',
    resources: 'Resources',
    resourcesMissing: 'what management decided on resources',
    quoted: (title: string) => `“${title}”`,
    dated: (day: string) => `, dated ${day}`,
    confirmed: (day: string) => `, confirmed on ${day}`,
  },
  de: {
    title: de.managementReview,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument hält fest, wie die ${de.management} von ${organization} das ${de.ismsLong} (${de.isms}) bewertet hat: was bewertet und was entschieden wurde.`,
    organizationMissing: `Name der ${de.organization}`,
    review: 'Die Bewertung',
    dateLabel: 'Datum',
    dateMissing: 'wann',
    periodLabel: 'Bewerteter Zeitraum',
    periodText: (from: string, to: string) => `${from} bis ${to}`,
    periodMissing: 'der bewertete Zeitraum',
    fromMissing: 'Beginn des Zeitraums',
    toMissing: 'Ende des Zeitraums',
    periodReversed: 'ein Zeitraum, der vor seinem Ende beginnt',
    participantsLabel: 'Teilnehmende',
    participantsMissing: 'wer teilgenommen hat',
    basisText: (today: string) =>
      `Erstellt am ${today}. Die Zahlen unter 5 sind für den bewerteten Zeitraum gezählt. Für die Zahlen unter 6 führt Isolator keinen Verlauf; sie geben den Stand vom ${today} wieder.`,
    previous: 'Die vorige Bewertung',
    previousText: (title: string, dated: string) => `Die vorige ${de.managementReview} ist ${title}${dated}.`,
    previousMissing: 'was aus den Entscheidungen der vorigen Bewertung geworden ist',
    firstMissing: 'was aus den Entscheidungen der vorigen Bewertung geworden ist, oder dass dies die erste ist',
    changes: 'Änderungen und Rückmeldungen',
    contextLabel: `Änderungen im ${de.context}`,
    contextMissing: `was sich innerhalb und außerhalb der ${de.organization} geändert hat, auch an ${de.requirements} von außen`,
    feedbackLabel: de.feedback,
    feedbackMissing: `die ${de.feedback}`,
    counted: 'Im bewerteten Zeitraum',
    asOf: (today: string) => `Stand ${today}`,
    nonconformities: `${de.nonconformities} und ${de.correctiveActions}`,
    nonconformitiesNone: `Im bewerteten Zeitraum war keine ${de.nonconformity} offen, festgestellt oder abgeschlossen.`,
    nonconformitiesNoneOpen: `Keine ${de.nonconformity} ist offen.`,
    audits: `Interne ${de.audits}`,
    auditText: (title: string, dated: string) => `Der letzte ${de.auditReport} ist ${title}${dated}.`,
    auditMissing: `was das letzte interne ${de.audit} ergeben hat`,
    objectives: de.objectives,
    objectivesText: (title: string) => `Die ${de.objectives} sind in ${title} festgelegt.`,
    objectivesDocumentMissing: `das Dokument, das die ${de.objectives} festlegt`,
    objectivesMissing: `wie weit die ${de.objectives} erreicht wurden`,
    treatment: de.riskTreatment,
    treatmentText: `Offene ${de.tasks} zur ${de.riskTreatment}:`,
    treatmentNone: `Offene ${de.tasks} zur ${de.riskTreatment}: keine`,
    decisions: 'Entscheidungen',
    improvements: de.improvements,
    improvementsMissing: `was die ${de.management} zu ${de.improvements} entschieden hat`,
    ismsChanges: `Änderungen am ${de.isms}`,
    ismsChangesMissing: `was die ${de.management} zu Änderungen am ${de.isms} entschieden hat`,
    resources: 'Ressourcen',
    resourcesMissing: `was die ${de.management} zu Ressourcen entschieden hat`,
    quoted: (title: string) => `„${title}“`,
    dated: (day: string) => ` vom ${day}`,
    confirmed: (day: string) => `, bestätigt am ${day}`,
  },
};

type Words = (typeof wording)[Language];

/** ", dated …" for a Document whose version carries a date, ", confirmed on …" for one that doesn't. */
function datedOf(w: Words, language: Language, document: DraftDocument): string {
  if (document.datedOn) return w.dated(date(language, document.datedOn));
  if (document.confirmedOn) return w.confirmed(date(language, document.confirmedOn));
  return '';
}

/** The period reviewed as given: an end left out is a gap, and so is a period that ends before it starts. */
function periodReviewed(w: Words, day: (iso: string) => string, from?: string, to?: string): string {
  if (!from && !to) return gap(w.periodMissing);
  if (from && to && from > to) return gap(w.periodReversed);
  return w.periodText(from ? day(from) : gap(w.fromMissing), to ? day(to) : gap(w.toMissing));
}

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const day = (iso: string) => date(language, iso);
  const organization = records.organizationName || gap(w.organizationMissing);
  const when = text(answers, 'date');
  const from = text(answers, 'from');
  const to = text(answers, 'to');
  const period = periodOf(answers);
  const figures = periodFigures(records, period ?? { from: today, to: today }, today);
  const participants = lines(answers, 'participants');
  const previous = documentsByDate(records, 'management_review').find((document) => document.versionInForce !== null);
  const audit = documentsByDate(records, 'internal_audit_report')[0];
  const objectives = documentOf(records, 'objectives');
  // Open now, or open at any time in the period: found before it ended, not closed before it began.
  const nonconformities = records.nonconformities.filter(
    (nonconformity) =>
      nonconformity.open ||
      (period &&
        nonconformity.foundOn <= period.to &&
        (nonconformity.closedOn === null || nonconformity.closedOn >= period.from)),
  );
  const treatment = records.tasks.filter(
    (task) => task.belongsTo?.kind === 'risk' && (task.state === 'open' || task.state === 'proposed'),
  );

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.review),
      `- ${w.dateLabel}: ${when ? day(when) : gap(w.dateMissing)}`,
      `- ${w.periodLabel}: ${periodReviewed(w, day, from, to)}`,
      ...(participants.length
        ? [`- ${w.participantsLabel}:`, ...participants.map((participant) => `  - ${participant}`)]
        : [`- ${w.participantsLabel}: ${gap(w.participantsMissing)}`]),
      w.basisText(day(today)),
    ],
    [
      heading(3, w.previous),
      ...(previous ? [w.previousText(w.quoted(previous.title), datedOf(w, language, previous))] : []),
      text(answers, 'previousActions') ?? gap(previous ? w.previousMissing : w.firstMissing),
    ],
    [
      heading(4, w.changes),
      `${w.contextLabel}: ${text(answers, 'contextChanges') ?? gap(w.contextMissing)}`,
      `${w.feedbackLabel}: ${text(answers, 'feedback') ?? gap(w.feedbackMissing)}`,
    ],
    [
      heading(5, w.counted),
      ...(period ? countedLines(language, figures) : [gap(from && to ? w.periodReversed : w.periodMissing)]),
    ],
    [heading(6, w.asOf(day(today))), ...asOfTodayLines(language, records, figures)],
    [
      heading(7, w.nonconformities),
      ...(nonconformities.length
        ? nonconformities.flatMap((nonconformity) => nonconformityLines(language, records, nonconformity, today))
        : [period ? w.nonconformitiesNone : w.nonconformitiesNoneOpen]),
    ],
    [
      heading(8, w.audits),
      audit ? w.auditText(w.quoted(audit.title), datedOf(w, language, audit)) : gap(w.auditMissing),
    ],
    [
      heading(9, w.objectives),
      objectives ? w.objectivesText(w.quoted(objectives.title)) : gap(w.objectivesDocumentMissing),
      text(answers, 'objectivesStatus') ?? gap(w.objectivesMissing),
    ],
    [
      heading(10, w.treatment),
      ...(treatment.length
        ? [
            w.treatmentText,
            ...bullets(
              treatment.map(
                (task) => `${task.belongsTo!.ref} ${task.title}: ${taskState(language, records, task, today)}`,
              ),
            ),
          ]
        : [w.treatmentNone]),
    ],
    [
      heading(11, w.decisions),
      ...bullets([
        `${w.improvements}: ${gap(w.improvementsMissing)}`,
        `${w.ismsChanges}: ${gap(w.ismsChangesMissing)}`,
        `${w.resources}: ${gap(w.resourcesMissing)}`,
      ]),
    ],
  ]);
}

export const managementReview: DraftTemplate = {
  kind: 'management_review',
  needs: [
    'risks',
    'riskAssessments',
    'tasks',
    'incidents',
    'nonconformities',
    'supplierReviews',
    'evidence',
    'soa',
    'scans',
    'documents',
  ],
  questions: [
    { id: 'date', type: 'date', label: 'Date of the review' },
    {
      id: 'from',
      type: 'date',
      label: 'Period reviewed from',
      hint: 'Figures with a date are counted for the period. The rest are taken as they stand today.',
      prefill: ({ today }) => defaultPeriod(today).from,
    },
    { id: 'to', type: 'date', label: 'Period reviewed to', prefill: ({ today }) => defaultPeriod(today).to },
    { id: 'participants', type: 'lines', label: 'Participants', hint: 'One per line.' },
    {
      id: 'previousActions',
      type: 'longText',
      label: 'What came of the previous review’s decisions',
      hint: 'Leave it empty if this is the first review: the draft then asks you to say so.',
    },
    {
      id: 'contextChanges',
      type: 'longText',
      label: 'Changes in context',
      hint: 'What has changed inside and outside the organization, and in what customers, authorities and others require.',
    },
    { id: 'feedback', type: 'longText', label: 'Feedback from interested parties' },
    { id: 'objectivesStatus', type: 'longText', label: 'How far the objectives were met' },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
