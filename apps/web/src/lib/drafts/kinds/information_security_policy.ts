import { choice, lines, memberName, text } from '../answers';
import { bullets, compose, heading, suggestion } from '../format';
import { gap } from '../gaps';
import { REVIEW_INTERVALS } from '../options';
import { documentOf } from '../records';
import { de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// The information security policy (5.2): short, in our own words, and tied to this Organization by
// its name and the titles of its scope and objectives Documents, so it can't pass for a generic one.

const wording = {
  en: {
    title: 'Information security policy',
    purpose: 'Purpose',
    purposeText: (organization: string, scope: string) =>
      `This policy sets out how ${organization} protects the confidentiality, integrity and availability of its information. It applies to the information security management system (ISMS) whose scope is described in the document “${scope}”.`,
    everyone: (organization: string) =>
      `Everyone who works for ${organization} follows this policy and the rules that build on it.`,
    organizationMissing: 'the organization’s name',
    scopeMissing: 'the title of the scope Document',
    commitments: 'Commitments',
    commitmentsText: (organization: string) => `The management of ${organization} commits to:`,
    commitmentList: (organization: string) => [
      `comply with the laws, regulations, contracts and other requirements on information security that apply to ${organization};`,
      'keep improving the ISMS: find weaknesses and fix them, and learn from every incident and audit;',
      'set information security objectives, measure them and review them regularly.',
    ],
    objectives: 'Objectives',
    objectivesText: (objectives: string) =>
      `The information security objectives are set out in the document “${objectives}”, which also says how they are measured and reviewed.`,
    objectivesMissing: 'the title of the objectives document',
    communication: 'Communication',
    staffMissing: 'how the policy reaches staff',
    recipientsText: 'Other interested parties that receive the policy:',
    recipientsMissing: 'which interested parties receive the policy, or that none do',
    approval: 'Approval and review',
    signerText: (signer: string) => `Approved on behalf of the management by: ${signer}`,
    signerMissing: 'who',
    reviewText: (interval: string) =>
      `This policy is reviewed ${interval}.`,
    reviewTrigger: suggestion('en', 'it is also reviewed whenever the organization or its risks change significantly.'),
    intervalMissing: 'how often',
  },
  de: {
    title: de.policy,
    purpose: 'Zweck',
    purposeText: (organization: string, scope: string) =>
      `Diese ${de.policyShort} legt fest, wie bei ${organization} die Vertraulichkeit, Integrität und Verfügbarkeit von Informationen geschützt werden. Sie gilt für das ${de.ismsLong} (${de.isms}), dessen ${de.scope} im Dokument „${scope}“ beschrieben ist.`,
    everyone: (organization: string) =>
      `Alle, die für ${organization} arbeiten, halten diese ${de.policyShort} und die darauf aufbauenden Regeln ein.`,
    organizationMissing: `Name der ${de.organization}`,
    scopeMissing: `Titel des Dokuments zum ${de.scope}`,
    commitments: 'Verpflichtungen',
    commitmentsText: (organization: string) => `Die ${de.management} von ${organization} verpflichtet sich,`,
    commitmentList: (organization: string) => [
      `die Gesetze, Vorschriften, Verträge und sonstigen ${de.requirements} an die Informationssicherheit einzuhalten, die für ${organization} gelten;`,
      `das ${de.isms} laufend zu verbessern: Schwachstellen zu finden und zu beheben und aus jedem ${de.incident} und jedem ${de.audit} zu lernen;`,
      `${de.objectives} festzulegen, zu messen und regelmäßig zu überprüfen.`,
    ],
    objectives: de.objectivesShort,
    objectivesText: (objectives: string) =>
      `Die ${de.objectives} sind im Dokument „${objectives}“ festgelegt. Dort steht auch, wie sie gemessen und überprüft werden.`,
    objectivesMissing: `Titel des Dokuments, das die ${de.objectives} festlegt`,
    communication: 'Bekanntmachung',
    staffMissing: `wie alle, die für die ${de.organization} arbeiten, die ${de.policyShort} erhalten`,
    recipientsText: `${de.otherInterestedParties}, die die ${de.policyShort} erhalten:`,
    recipientsMissing: `wer außerhalb der ${de.organization} die ${de.policyShort} erhält, oder dass niemand sie erhält`,
    approval: 'Freigabe und Überprüfung',
    signerText: (signer: string) => `Im Namen der ${de.management} freigegeben von: ${signer}`,
    signerMissing: 'wer',
    reviewText: (interval: string) =>
      `Diese ${de.policyShort} wird ${interval} überprüft.`,
    reviewTrigger: suggestion(
      'de',
      `Sie wird außerdem überprüft, wenn sich die ${de.organization} oder ihre ${de.risks} wesentlich ändern.`,
    ),
    intervalMissing: 'wie oft',
  },
};

function write(language: Language, { records, answers }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const scope = documentOf(records, 'scope')?.title ?? gap(w.scopeMissing);
  const objectives = documentOf(records, 'objectives')?.title ?? gap(w.objectivesMissing);

  const recipients = lines(answers, 'recipients');
  const signer = memberName(records, text(answers, 'signer')) ?? gap(w.signerMissing);
  const interval =
    choice(answers, 'interval', REVIEW_INTERVALS)?.wording[language] ?? gap(w.intervalMissing);

  return compose([
    [heading(1, w.purpose), w.purposeText(organization, scope), w.everyone(organization)],
    [heading(2, w.commitments), w.commitmentsText(organization), ...bullets(w.commitmentList(organization))],
    [heading(3, w.objectives), w.objectivesText(objectives)],
    [
      heading(4, w.communication),
      text(answers, 'staff') ?? gap(w.staffMissing),
      '',
      ...(recipients.length ? [w.recipientsText, ...bullets(recipients)] : [gap(w.recipientsMissing)]),
    ],
    [heading(5, w.approval), w.signerText(signer), w.reviewText(interval), w.reviewTrigger],
  ]);
}

export const informationSecurityPolicy: DraftTemplate = {
  kind: 'information_security_policy',
  needs: ['documents'],
  questions: [
    { id: 'signer', type: 'member', label: 'Who approves the policy for the management?' },
    {
      id: 'staff',
      type: 'longText',
      label: 'How does the policy reach staff?',
      hint: 'Such as the intranet, onboarding for new staff, and a yearly awareness session.',
    },
    {
      id: 'recipients',
      type: 'lines',
      label: 'Which interested parties receive the policy?',
      hint: 'One per line, such as “Customers, on request”. Write “None” if no one outside does.',
    },
    { id: 'interval', type: 'choice', label: 'How often is it reviewed?', options: REVIEW_INTERVALS },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
