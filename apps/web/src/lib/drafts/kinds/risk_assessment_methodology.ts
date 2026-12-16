import { memberName, text } from '../answers';
import { bullets, compose, date, heading, suggestion } from '../format';
import { gap } from '../gaps';
import { RISK_BANDS, riskBandRanges } from '../options';
import { de } from '../terms';
import type { DraftInput, DraftRecords, DraftTemplate, Language } from '../types';

// How risks are found, rated and evaluated (6.1.2). Every fact about how Isolator scores, bands
// and confirms risks comes from the code or the risk criteria, never from a copy in this file.

const wording = {
  en: {
    title: 'Risk assessment methodology',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document describes how ${organization} finds, rates and evaluates the risks to its information, so that every Risk assessment is done the same way and its results can be compared with the last one.`,
    organizationMissing: 'the organization’s name',
    finding: 'Finding risks',
    findingText: [
      'Risks are recorded in the risk register in Isolator. Each risk has a risk owner, who is accountable for it, and can name the assets it affects.',
      suggestion(
        'en',
        'risks are looked for wherever the confidentiality, integrity or availability of information could suffer: for the assets in the asset register, for the Suppliers, and for the issues in the organizational context.',
      ),
    ],
    rating: 'Rating risks',
    ratingText: 'Each risk is rated on two scales of five levels.',
    likelihood: 'Likelihood:',
    impact: 'Impact:',
    levelsMissing: 'the names of the likelihood and impact levels',
    score: 'A risk’s score is its likelihood times its impact, from 1 to 25. The score falls in one of four bands:',
    evaluating: 'Evaluating risks',
    threshold: (threshold: number) =>
      `The acceptance threshold is ${threshold}. A risk scoring above it needs a treatment before its rating can be confirmed. A risk at or below it can be accepted as it is. Once treated, a risk is rated again, and that rating is the risk that remains.`,
    thresholdMissing: 'the acceptance threshold',
    defaults: 'whether these criteria, still Isolator’s defaults, fit the organization: save them in Isolator once they do',
    confirmations: 'Confirmations',
    confirmationsText:
      'Each risk’s rating and treatment are confirmed in Isolator, which records who confirmed them and when. A change to either needs a new Confirmation.',
    status: (asOf: string, open: number, confirmed: number) =>
      `As of ${asOf}: ${open} open ${open === 1 ? 'risk' : 'risks'}, ${confirmed} of them confirmed.`,
    noRisks: (asOf: string) => `As of ${asOf}, the risk register is still empty.`,
    when: 'When risks are assessed',
    whenText:
      'A Risk assessment covers the whole risk register. It can only be completed once every open risk is confirmed, and completing it keeps a copy of the register as it stood.',
    yearly: (next: string) =>
      `Risk assessments are done once a year: the next one is due one year after the last. Next due: ${next}.`,
    firstNotStarted:
      'Risk assessments are done once a year, one year after the last. The first one has not been started yet.',
    triggers: 'An extra Risk assessment is done when:',
    triggersMissing: 'what counts as a significant change that calls for an extra Risk assessment',
    assessor: (who: string) => `${who} runs the Risk assessments.`,
    assessorMissing: 'who',
  },
  de: {
    title: de.riskAssessmentMethod,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument beschreibt, wie ${organization} ${de.risks} für die eigenen Informationen findet, einstuft und bewertet, damit jede ${de.riskAssessment} gleich abläuft und ihre Ergebnisse mit der vorigen vergleichbar sind.`,
    organizationMissing: `Name der ${de.organization}`,
    finding: `${de.risks} finden`,
    findingText: [
      `${de.risks} werden im ${de.riskRegister} in Isolator erfasst. Jedes ${de.risk} hat einen ${de.riskOwner}, der dafür verantwortlich ist, und kann die betroffenen ${de.assets} nennen.`,
      suggestion(
        'de',
        `${de.risks} werden überall gesucht, wo die Vertraulichkeit, Integrität oder Verfügbarkeit von Informationen leiden könnte: bei den ${de.assets} im ${de.assetRegister}, bei den ${de.suppliers} und bei den Themen im ${de.context}.`,
      ),
    ],
    rating: `${de.risks} einstufen`,
    ratingText: `Jedes ${de.risk} wird auf zwei Skalen mit je fünf Stufen eingestuft.`,
    likelihood: `${de.likelihood}:`,
    impact: `${de.impact}:`,
    levelsMissing: `die Namen der Stufen für ${de.likelihood} und ${de.impact}`,
    score: `Der ${de.riskScore} ist ${de.likelihood} mal ${de.impact}, von 1 bis 25. Er fällt in eine von vier ${de.riskBands}:`,
    evaluating: `${de.risks} bewerten`,
    threshold: (threshold: number) =>
      `Die ${de.acceptanceThreshold} liegt bei ${threshold}. Ein ${de.risk} mit einem höheren Wert braucht eine ${de.riskTreatment}, bevor seine ${de.rating} bestätigt werden kann. Ein ${de.risk} bis zu diesem Wert kann so akzeptiert werden. Nach der ${de.treatment} wird ein ${de.risk} erneut eingestuft; diese ${de.rating} ist das verbleibende ${de.risk}.`,
    thresholdMissing: `die ${de.acceptanceThreshold}`,
    defaults: `ob diese ${de.riskCriteria}, noch die Vorgaben von Isolator, zur ${de.organization} passen: in Isolator speichern, sobald sie passen`,
    confirmations: de.confirmations,
    confirmationsText: `Für jedes ${de.risk} werden ${de.rating} und ${de.treatment} in Isolator bestätigt. Isolator hält fest, wer bestätigt hat und wann. Jede Änderung braucht eine neue ${de.confirmation}.`,
    status: (asOf: string, open: number, confirmed: number) =>
      `Offene ${de.risks}, Stand ${asOf}: ${open}, davon bestätigt: ${confirmed}.`,
    noRisks: (asOf: string) => `Stand ${asOf} ist das ${de.riskRegister} noch leer.`,
    when: `Wann ${de.risks} beurteilt werden`,
    whenText: `Eine ${de.riskAssessment} umfasst das ganze ${de.riskRegister}. Sie lässt sich erst abschließen, wenn jedes offene ${de.risk} bestätigt ist. Beim Abschluss bewahrt Isolator das ${de.riskRegister} in diesem Stand als Kopie auf.`,
    yearly: (next: string) =>
      `Eine ${de.riskAssessment} findet einmal im Jahr statt, ein Jahr nach der vorigen. Nächste Fälligkeit: ${next}.`,
    firstNotStarted: `Eine ${de.riskAssessment} findet einmal im Jahr statt, ein Jahr nach der vorigen. Die erste hat noch nicht begonnen.`,
    triggers: `Eine zusätzliche ${de.riskAssessment} findet statt, wenn:`,
    triggersMissing: `was als wesentliche Änderung gilt, die eine zusätzliche ${de.riskAssessment} auslöst`,
    assessor: (who: string) => `${who} führt die ${de.riskAssessment} durch.`,
    assessorMissing: 'wer',
  },
};

type Words = (typeof wording)[Language];

function rating(w: Words, language: Language, records: DraftRecords): string[] {
  const criteria = records.riskCriteria;
  const levels = (names: readonly string[]) => bullets(names.map((name, index) => `${index + 1}: ${name}`));
  return [
    w.ratingText,
    ...(criteria
      ? [w.likelihood, ...levels(criteria.likelihoodLevels), '', w.impact, ...levels(criteria.impactLevels)]
      : [gap(w.levelsMissing)]),
    '',
    w.score,
    ...bullets(riskBandRanges().map(({ band, from, to }) => `${RISK_BANDS[band][language]}: ${from}–${to}`)),
  ];
}

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const asOf = date(language, today);
  const criteria = records.riskCriteria;
  const open = records.risks.length;
  const confirmed = records.risks.filter((risk) => risk.confirmed).length;
  const triggers = text(answers, 'triggers');
  const assessor = memberName(records, text(answers, 'assessor')) ?? gap(w.assessorMissing);

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [heading(2, w.finding), ...w.findingText],
    [heading(3, w.rating), ...rating(w, language, records)],
    [
      heading(4, w.evaluating),
      criteria ? w.threshold(criteria.acceptanceThreshold) : gap(w.thresholdMissing),
      ...(criteria && !criteria.saved ? [gap(w.defaults)] : []),
    ],
    [
      heading(5, w.confirmations),
      w.confirmationsText,
      open ? w.status(asOf, open, confirmed) : w.noRisks(asOf),
    ],
    [
      heading(6, w.when),
      w.whenText,
      records.nextRiskAssessment ? w.yearly(date(language, records.nextRiskAssessment)) : w.firstNotStarted,
      '',
      w.triggers,
      triggers ?? gap(w.triggersMissing),
      '',
      w.assessor(assessor),
    ],
  ]);
}

export const riskAssessmentMethodology: DraftTemplate = {
  kind: 'risk_assessment_methodology',
  needs: ['risks', 'riskCriteria', 'riskAssessments'],
  questions: [
    { id: 'assessor', type: 'member', label: 'Who runs the Risk assessments?' },
    {
      id: 'triggers',
      type: 'longText',
      label: 'What calls for an extra Risk assessment?',
      hint: 'Significant changes, such as a new site, a new main system or Supplier, a serious incident, or a change in the law.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
