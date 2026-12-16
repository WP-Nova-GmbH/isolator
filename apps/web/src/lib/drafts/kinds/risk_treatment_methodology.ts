import type { RiskTreatment } from '@/lib/risks';
import { memberName, text } from '../answers';
import { bullets, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { RISK_TREATMENTS } from '../options';
import { de } from '../terms';
import type { DraftInput, DraftRecords, DraftTemplate, Language } from '../types';

// How risks are treated, and how the plan and the remaining risks are approved (6.1.3). The
// risk register and the Statement of Applicability are named, never copied: they stay in Isolator.

const TREATMENTS: readonly RiskTreatment[] = ['mitigate', 'accept', 'transfer', 'avoid'];

const wording = {
  en: {
    title: 'Risk treatment methodology',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document describes how ${organization} decides what to do about each risk, and how the plan and the risks that remain are approved.`,
    organizationMissing: 'the organization’s name',
    options: 'Treatment options',
    optionsText: (threshold: string) =>
      `For each risk above the acceptance threshold of ${threshold}, the risk owner chooses one of four options:`,
    thresholdMissing: 'the value from the risk criteria',
    explain: {
      mitigate: 'lower the likelihood or the impact with controls',
      accept: 'knowingly keep the risk as it is',
      transfer: 'share the risk with another party, such as an insurer',
      avoid: 'stop the activity that causes the risk',
    } satisfies Record<RiskTreatment, string>,
    controls: 'Controls',
    controlsText:
      'Controls chosen to treat a risk are linked to the risk in Isolator. They are checked against the controls of Annex A in the Statement of Applicability, which records for each control whether it applies, why, and how far it is implemented.',
    plan: 'Treatment plan',
    planText:
      'The treatment plan is kept in the risk register in Isolator: each risk’s treatment, its rating after treatment, and the Tasks that carry it out, each with an owner and a due date once agreed.',
    progress: 'Progress is reviewed as follows:',
    progressMissing: 'how progress on the treatment plan is reviewed',
    approval: 'Approval and remaining risk',
    approvalText:
      'The risk owner approves the treatment and accepts the risk that remains by confirming the risk’s rating and treatment in Isolator. A risk with a treatment is rated again after treatment before it can be confirmed.',
    acceptor: (who: string) =>
      `A risk that remains above the acceptance threshold after treatment needs the approval of ${who}, in addition to the risk owner’s Confirmation.`,
    acceptorMissing: 'who',
    status: 'Status',
    statusText: (asOf: string) => `Treatments in the risk register, as of ${asOf}:`,
    noTreatment: 'No treatment chosen yet',
    remaining: 'Still above the acceptance threshold after treatment:',
    noneRemaining: 'No treated risk is still above the acceptance threshold.',
    unrated: 'With a treatment, but not yet rated after treatment:',
    registerEmpty: (asOf: string) => `As of ${asOf}, the risk register is still empty.`,
  },
  de: {
    title: de.riskTreatmentMethod,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument beschreibt, wie ${organization} entscheidet, was mit jedem ${de.risk} geschieht, und wie der Plan und die verbleibenden ${de.risks} freigegeben werden.`,
    organizationMissing: `Name der ${de.organization}`,
    options: de.treatmentOptions,
    optionsText: (threshold: string) =>
      `Für jedes ${de.risk} über der ${de.acceptanceThreshold} von ${threshold} wählt der ${de.riskOwner} eine von vier Optionen:`,
    thresholdMissing: `Wert aus den ${de.riskCriteria}`,
    explain: {
      mitigate: `${de.likelihood} oder ${de.impact} mit ${de.controls} senken`,
      accept: `das ${de.risk} bewusst so tragen, wie es ist`,
      transfer: `das ${de.risk} mit einer anderen Partei teilen, etwa mit einer Versicherung`,
      avoid: `die Tätigkeit aufgeben, die das ${de.risk} verursacht`,
    } satisfies Record<RiskTreatment, string>,
    controls: de.controls,
    controlsText: `${de.controls}, die ein ${de.risk} behandeln sollen, sind in Isolator mit dem ${de.risk} verknüpft. Sie werden in der ${de.soa} mit den ${de.controls} aus Anhang A abgeglichen. Dort steht für jede ${de.control}, ob sie anwendbar ist, warum, und wie weit sie umgesetzt ist.`,
    plan: de.treatmentPlan,
    planText: `Der ${de.treatmentPlan} wird im ${de.riskRegister} in Isolator geführt: für jedes ${de.risk} die ${de.treatment}, die ${de.rating} nach der ${de.treatment} und die ${de.tasks}, die sie umsetzen, jede mit verantwortlicher Person und Fälligkeit, sobald sie vereinbart ist.`,
    progress: 'Der Fortschritt wird so überprüft:',
    progressMissing: `wie der Fortschritt beim ${de.treatmentPlan} überprüft wird`,
    approval: `Freigabe und verbleibendes ${de.risk}`,
    approvalText: `Der ${de.riskOwner} gibt die ${de.treatment} frei und akzeptiert das verbleibende ${de.risk} mit der ${de.confirmation} von ${de.rating} und ${de.treatment} in Isolator. Ein ${de.risk} mit einer ${de.treatment} wird nach der ${de.treatment} erneut eingestuft, bevor es bestätigt werden kann.`,
    acceptor: (who: string) =>
      `Ein ${de.risk}, das nach der ${de.treatment} über der ${de.acceptanceThreshold} bleibt, braucht zusätzlich zur ${de.confirmation} durch den ${de.riskOwner} die Freigabe von ${who}.`,
    acceptorMissing: 'wer',
    status: 'Stand',
    statusText: (asOf: string) => `So werden die ${de.risks} im ${de.riskRegister} behandelt, Stand ${asOf}:`,
    noTreatment: `Noch keine ${de.treatment} gewählt`,
    remaining: `Nach der ${de.treatment} noch über der ${de.acceptanceThreshold}:`,
    noneRemaining: `Kein behandeltes ${de.risk} liegt noch über der ${de.acceptanceThreshold}.`,
    unrated: `Mit ${de.treatment}, aber noch ohne ${de.rating} nach der ${de.treatment}:`,
    registerEmpty: (asOf: string) => `Stand ${asOf} ist das ${de.riskRegister} noch leer.`,
  },
};

type Words = (typeof wording)[Language];

function status(w: Words, language: Language, records: DraftRecords, asOf: string): string[] {
  const { risks } = records;
  if (risks.length === 0) return [w.registerEmpty(asOf)];
  const counts = [
    ...TREATMENTS.map((treatment) => [
      RISK_TREATMENTS[treatment][language],
      risks.filter((risk) => risk.treatment === treatment).length,
    ] as const),
    [w.noTreatment, risks.filter((risk) => risk.treatment === null).length] as const,
  ].filter(([, count]) => count > 0);
  // Only a rating after treatment says what remains; until then a risk is listed as not rated.
  const treated = risks.filter((risk) => risk.treatment !== null);
  const remaining = treated.filter((risk) => risk.residualBand !== null && risk.aboveThreshold);
  const unrated = treated.filter((risk) => risk.residualBand === null);
  const named = (list: typeof risks) => bullets(list.map((risk) => `${risk.ref} ${risk.title}`));
  return [
    w.statusText(asOf),
    ...bullets(counts.map(([label, count]) => `${label}: ${count}`)),
    '',
    ...(remaining.length ? [w.remaining, ...named(remaining)] : [w.noneRemaining]),
    ...(unrated.length ? ['', w.unrated, ...named(unrated)] : []),
  ];
}

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const threshold = records.riskCriteria
    ? String(records.riskCriteria.acceptanceThreshold)
    : gap(w.thresholdMissing);
  const acceptor = memberName(records, text(answers, 'acceptor')) ?? gap(w.acceptorMissing);

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.options),
      w.optionsText(threshold),
      ...bullets(TREATMENTS.map((treatment) => `${RISK_TREATMENTS[treatment][language]}: ${w.explain[treatment]}`)),
    ],
    [heading(3, w.controls), w.controlsText],
    [heading(4, w.plan), w.planText, '', w.progress, text(answers, 'progress') ?? gap(w.progressMissing)],
    [heading(5, w.approval), w.approvalText, w.acceptor(acceptor)],
    [heading(6, w.status), ...status(w, language, records, date(language, today))],
  ]);
}

export const riskTreatmentMethodology: DraftTemplate = {
  kind: 'risk_treatment_methodology',
  needs: ['risks'],
  questions: [
    {
      id: 'acceptor',
      type: 'member',
      label: 'Who may accept a risk that remains above the threshold?',
      hint: 'Usually someone in the management.',
    },
    {
      id: 'progress',
      type: 'longText',
      label: 'How is progress on the treatment plan reviewed?',
      hint: 'Such as “Open Tasks are reviewed every month in the ISMS meeting”.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
