import { roleLabels } from '@/lib/members';
import { choice, lines, memberName, rows, text } from '../answers';
import { blocks, bullets, compose, date, heading, suggestion } from '../format';
import { gap } from '../gaps';
import { REVIEW_INTERVALS } from '../options';
import { documentOf, documentsByDate } from '../records';
import { de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// The internal audit programme (9.2.2): how often audits run, the audits planned, what they check
// against, how auditors stay objective, and who receives the results. From the records: the scope
// Document, earlier audit reports, open Nonconformities as areas to look at, and the Members who
// could audit.

const wording = {
  en: {
    title: 'Internal audit programme',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This programme sets out when ${organization} audits its information security management system (ISMS), what each audit covers, who audits, and against which criteria.`,
    organizationMissing: 'the organization’s name',
    scope: 'Scope',
    scopeText: (title: string) => `The audits cover the ISMS within its scope, as set out in ${title}.`,
    quoted: (title: string) => `“${title}”`,
    scopeMissing: 'the title of the scope Document',
    frequency: 'How often',
    frequencyText: (how: string) => `Internal audits run ${how}.`,
    frequencyMissing: 'how often',
    earlier: 'Reports of earlier internal audits in Isolator:',
    planned: 'Planned audits',
    dateLabel: 'Date',
    dateMissing: 'when',
    areaLabel: 'Area',
    areaMissing: 'what it covers',
    auditorLabel: 'Auditor',
    auditorMissing: 'who',
    plannedMissing: 'the planned audits, each with its date, area and auditor',
    areas: suggestion('en', 'these open Nonconformities as areas to look at:'),
    auditors: (asOf: string) => `Members in Isolator who could audit, as of ${asOf}:`,
    criteria: 'Audit criteria',
    criteriaMissing: 'the criteria the audits check against',
    objectivity: 'Objectivity',
    objectivityMissing: 'how auditors stay objective',
    results: 'Results',
    resultsText: 'The results go to:',
    resultsMissing: 'who receives the results',
  },
  de: {
    title: de.auditProgramme,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Programm legt fest, wann ${organization} das ${de.ismsLong} (${de.isms}) auditiert, was jedes ${de.audit} umfasst, wer auditiert und nach welchen Kriterien.`,
    organizationMissing: `Name der ${de.organization}`,
    scope: de.scope,
    scopeText: (title: string) =>
      `Die ${de.audits} umfassen das ${de.isms} in seinem ${de.scope}, wie in ${title} festgelegt.`,
    quoted: (title: string) => `„${title}“`,
    scopeMissing: `Titel des Dokuments zum ${de.scope}`,
    frequency: 'Häufigkeit',
    frequencyText: (how: string) => `Interne ${de.audits} finden ${how} statt.`,
    frequencyMissing: 'wie oft',
    earlier: `Berichte über frühere interne ${de.audits} in Isolator:`,
    planned: `Geplante ${de.audits}`,
    dateLabel: 'Datum',
    dateMissing: 'wann',
    areaLabel: 'Bereich',
    areaMissing: 'was es umfasst',
    auditorLabel: de.auditor,
    auditorMissing: 'wer',
    plannedMissing: `die geplanten ${de.audits}, jeweils mit Datum, Bereich und ${de.auditor}`,
    areas: suggestion('de', `Diese offenen ${de.nonconformities} als Bereiche für die ${de.audits}:`),
    auditors: (asOf: string) => `${de.members} in Isolator, die auditieren könnten, Stand ${asOf}:`,
    criteria: de.auditCriteria,
    criteriaMissing: `die Kriterien, nach denen die ${de.audits} prüfen`,
    objectivity: 'Objektivität',
    objectivityMissing: `wie die ${de.auditors} objektiv bleiben`,
    results: 'Ergebnisse',
    resultsText: 'Die Ergebnisse erhalten:',
    resultsMissing: 'wer die Ergebnisse erhält',
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const day = (iso: string) => date(language, iso);
  const organization = records.organizationName || gap(w.organizationMissing);
  const scope = documentOf(records, 'scope');
  const frequency = choice(answers, 'frequency', REVIEW_INTERVALS);
  const earlier = documentsByDate(records, 'internal_audit_report');
  const planned = rows(answers, 'planned');
  const open = records.nonconformities.filter((nonconformity) => nonconformity.open);
  const recipients = lines(answers, 'recipients');

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [heading(2, w.scope), w.scopeText(scope ? w.quoted(scope.title) : gap(w.scopeMissing))],
    [
      heading(3, w.frequency),
      w.frequencyText(frequency ? frequency.wording[language] : gap(w.frequencyMissing)),
      ...(earlier.length
        ? [
            w.earlier,
            ...bullets(
              earlier.map((report) => `${w.quoted(report.title)}${report.date ? `, ${day(report.date)}` : ''}`),
            ),
          ]
        : []),
    ],
    [
      heading(4, w.planned),
      ...(planned.length
        ? blocks(planned, [
            { id: 'date', label: w.dateLabel, missing: w.dateMissing, show: day },
            { id: 'area', label: w.areaLabel, missing: w.areaMissing },
            { id: 'auditor', label: w.auditorLabel, missing: w.auditorMissing, show: (id) => memberName(records, id) },
          ])
        : [gap(w.plannedMissing)]),
      ...(open.length
        ? ['', w.areas, ...bullets(open.map((nonconformity) => `${nonconformity.ref} ${nonconformity.title}`))]
        : []),
      ...(records.members.length
        ? [
            '',
            w.auditors(day(today)),
            ...bullets(records.members.map((member) => `${member.name}, ${roleLabels[member.role]}`)),
          ]
        : []),
    ],
    [heading(5, w.criteria), text(answers, 'criteria') ?? gap(w.criteriaMissing)],
    [heading(6, w.objectivity), text(answers, 'objectivity') ?? gap(w.objectivityMissing)],
    [
      heading(7, w.results),
      ...(recipients.length ? [w.resultsText, ...bullets(recipients)] : [gap(w.resultsMissing)]),
    ],
  ]);
}

export const auditProgramme: DraftTemplate = {
  kind: 'audit_programme',
  needs: ['documents', 'nonconformities'],
  questions: [
    { id: 'frequency', type: 'choice', label: 'How often audits run', options: REVIEW_INTERVALS },
    {
      id: 'planned',
      type: 'table',
      label: 'Planned audits',
      hint: 'One row per audit. Over a cycle, the audits together should cover the whole ISMS.',
      columns: [
        { id: 'date', type: 'date', label: 'Date' },
        { id: 'area', type: 'text', label: 'Area' },
        { id: 'auditor', type: 'member', label: 'Auditor' },
      ],
    },
    {
      id: 'criteria',
      type: 'longText',
      label: 'Audit criteria',
      hint: 'What the audits check against, such as ISO/IEC 27001, your Statement of Applicability and your own policies.',
    },
    {
      id: 'objectivity',
      type: 'longText',
      label: 'How auditors stay objective',
      hint: 'Such as “No one audits their own work.”',
    },
    {
      id: 'recipients',
      type: 'lines',
      label: 'Who receives the results',
      hint: 'One per line, such as the management and the owners of the areas audited.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
