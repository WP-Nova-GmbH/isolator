import { lines, memberName, rows, text } from '../answers';
import { blocks, bullets, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { auditFindingsOf, documentOf } from '../records';
import { de } from '../terms';
import type { DraftInput, DraftRecords, DraftTemplate, Language } from '../types';

// An internal audit report (9.2.2): when, by whom, what was audited against which criteria, what
// was found, and the conclusion. Findings start as the Nonconformities found in an audit; the
// draft says they are recorded as Nonconformities in Isolator, and never creates one.

const wording = {
  en: {
    title: 'Internal audit report',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This report records an internal audit of the information security management system (ISMS) of ${organization}: what was audited, against which criteria, what was found, and the conclusion.`,
    organizationMissing: 'the organization’s name',
    audit: 'The audit',
    dateLabel: 'Date',
    dateMissing: 'when',
    auditorLabel: 'Auditor',
    auditorMissing: 'who',
    scopeLabel: 'Scope',
    scopeMissing: 'the title of the scope Document',
    programmeLabel: 'Programme',
    programmeMissing: 'the title of the audit programme',
    quoted: (title: string) => `“${title}”`,
    areas: 'Areas audited',
    areasMissing: 'the areas audited',
    criteria: 'Audit criteria',
    criteriaSuggested: (programme: string) => `As set out in the internal audit programme ${programme}.`,
    criteriaMissing: 'the criteria the audit checked against',
    findings: 'Findings',
    findingsText: 'Findings are recorded as Nonconformities in Isolator, where their correction is followed up.',
    findingLabel: 'Finding',
    findingMissing: 'what was found',
    nonconformityLabel: 'Nonconformity',
    nonconformityMissing: 'the Nonconformity it is recorded as in Isolator',
    findingsMissing: 'the findings, or that there were none',
    conclusion: 'Conclusion',
    conclusionMissing: 'what the audit concludes',
  },
  de: {
    title: de.auditReport,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieser Bericht hält ein internes ${de.audit} von ${organization} fest: was am ${de.ismsLong} (${de.isms}) auditiert wurde, nach welchen Kriterien, was festgestellt wurde und das Ergebnis.`,
    organizationMissing: `Name der ${de.organization}`,
    audit: `Das ${de.audit}`,
    dateLabel: 'Datum',
    dateMissing: 'wann',
    auditorLabel: de.auditor,
    auditorMissing: 'wer',
    scopeLabel: de.scope,
    scopeMissing: `Titel des Dokuments zum ${de.scope}`,
    programmeLabel: 'Programm',
    programmeMissing: `Titel des Dokuments zum ${de.auditProgramme}`,
    quoted: (title: string) => `„${title}“`,
    areas: 'Auditierte Bereiche',
    areasMissing: 'die auditierten Bereiche',
    criteria: de.auditCriteria,
    criteriaSuggested: (programme: string) => `Wie im ${de.auditProgramme} ${programme} festgelegt.`,
    criteriaMissing: `die Kriterien, nach denen das ${de.audit} geprüft hat`,
    findings: de.findings,
    findingsText: `${de.findings} werden in Isolator als ${de.nonconformities} erfasst und dort bis zur Korrektur nachverfolgt.`,
    findingLabel: de.finding,
    findingMissing: 'was festgestellt wurde',
    nonconformityLabel: de.nonconformity,
    nonconformityMissing: `die ${de.nonconformity}, als die sie in Isolator erfasst ist`,
    findingsMissing: `die ${de.findings}, oder dass es keine gab`,
    conclusion: 'Ergebnis',
    conclusionMissing: `was das ${de.audit} ergibt`,
  },
};

/** "As set out in the internal audit programme “…”", when there is a programme Document. */
function suggestedCriteria(records: DraftRecords, language: Language): string | undefined {
  const programme = documentOf(records, 'audit_programme');
  const w = wording[language];
  return programme ? w.criteriaSuggested(w.quoted(programme.title)) : undefined;
}

function write(language: Language, { records, answers }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const scope = documentOf(records, 'scope');
  const programme = documentOf(records, 'audit_programme');
  const when = text(answers, 'date');
  const areas = lines(answers, 'areas');
  const criteria = text(answers, 'criteria');
  // The suggestion the Member left as it was is written in the draft's language.
  const criteriaText =
    criteria && criteria === suggestedCriteria(records, 'en') ? suggestedCriteria(records, language) : criteria;
  const findings = rows(answers, 'findings');

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.audit),
      ...bullets([
        `${w.dateLabel}: ${when ? date(language, when) : gap(w.dateMissing)}`,
        `${w.auditorLabel}: ${memberName(records, text(answers, 'auditor')) ?? gap(w.auditorMissing)}`,
        `${w.scopeLabel}: ${scope ? w.quoted(scope.title) : gap(w.scopeMissing)}`,
        `${w.programmeLabel}: ${programme ? w.quoted(programme.title) : gap(w.programmeMissing)}`,
      ]),
    ],
    [heading(3, w.areas), ...(areas.length ? bullets(areas) : [gap(w.areasMissing)])],
    [heading(4, w.criteria), criteriaText ?? gap(w.criteriaMissing)],
    [
      heading(5, w.findings),
      ...(findings.length
        ? [
            w.findingsText,
            ...blocks(findings, [
              { id: 'finding', label: w.findingLabel, missing: w.findingMissing },
              { id: 'nonconformity', label: w.nonconformityLabel, missing: w.nonconformityMissing },
            ]),
          ]
        : [gap(w.findingsMissing)]),
    ],
    [heading(6, w.conclusion), text(answers, 'conclusion') ?? gap(w.conclusionMissing)],
  ]);
}

export const internalAuditReport: DraftTemplate = {
  kind: 'internal_audit_report',
  needs: ['documents', 'nonconformities'],
  questions: [
    { id: 'date', type: 'date', label: 'Date of the audit' },
    { id: 'auditor', type: 'member', label: 'Auditor' },
    { id: 'areas', type: 'lines', label: 'Areas audited', hint: 'One per line.' },
    {
      id: 'criteria',
      type: 'longText',
      label: 'Audit criteria',
      hint: 'What the audit checked against.',
      prefill: ({ records }) => suggestedCriteria(records, 'en'),
    },
    {
      id: 'findings',
      type: 'table',
      label: 'Findings',
      hint: 'The rows are the Nonconformities whose “Where it was found” mentions an audit: keep the ones from this audit. Record each new finding as a Nonconformity in Isolator, and give its ref here.',
      columns: [
        { id: 'finding', type: 'text', label: 'Finding' },
        { id: 'nonconformity', type: 'text', label: 'Nonconformity ref' },
      ],
      prefill: ({ records }) => {
        const found = auditFindingsOf(records);
        return found.length
          ? found.map((nonconformity) => ({ finding: nonconformity.title, nonconformity: nonconformity.ref }))
          : undefined;
      },
    },
    { id: 'conclusion', type: 'longText', label: 'Conclusion' },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
