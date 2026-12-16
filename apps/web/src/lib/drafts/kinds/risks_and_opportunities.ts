import { lines, memberName, rows } from '../answers';
import { blocks, bullets, bulletsOrGap, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { RISK_BANDS } from '../options';
import { documentOf } from '../records';
import { de } from '../terms';
import type { DraftInput, DraftRecords, DraftTemplate, Language } from '../types';

// Risks and opportunities for the ISMS (6.1.1). Risks to the Organization's information are
// assessed and treated in the risk register; this Document only lists those above the threshold.
// Risks to the ISMS itself, and its opportunities, come from the Member.

const wording = {
  en: {
    title: 'Risks and opportunities',
    purpose: 'Purpose',
    purposeText: (organization: string, context: string, parties: string) =>
      `This document sets out the risks and opportunities ${organization} addresses so that its information security management system (ISMS) achieves what it is meant to, and the actions planned for them. It builds on the documents ${context} and ${parties}.`,
    organizationMissing: 'the organization’s name',
    quoted: (title: string) => `“${title}”`,
    contextMissing: 'the title of the organizational context document',
    partiesMissing: 'the title of the interested parties document',
    information: 'Risks to information',
    informationText:
      'Risks to the information of the organization are assessed and treated in the risk register in Isolator, not in this document.',
    above: (threshold: number, asOf: string) =>
      `Risks above the acceptance threshold of ${threshold}, as of ${asOf}:`,
    noneAbove: (threshold: number, asOf: string) =>
      `As of ${asOf}, no risk is above the acceptance threshold of ${threshold}.`,
    riskLine: (label: string, band: string, owner: string) => `${label} (${band}), owner: ${owner}`,
    ownerMissing: 'the risk owner',
    registerEmpty: 'the risks to information: the risk register is still empty',
    isms: 'Risks to the ISMS',
    ismsMissing: 'what could keep the ISMS from achieving what it is meant to',
    opportunities: 'Opportunities',
    opportunitiesMissing: 'the opportunities for the ISMS',
    actions: 'Actions',
    actionLabel: 'Action',
    actionMissing: 'the action',
    ownerLabel: 'Owner',
    actionOwnerMissing: 'who is responsible',
    checkLabel: 'How its effect is checked',
    checkMissing: 'how its effect is checked',
    actionsMissing: 'the actions planned for these risks and opportunities',
  },
  de: {
    title: de.risksAndOpportunities,
    purpose: 'Zweck',
    purposeText: (organization: string, context: string, parties: string) =>
      `Dieses Dokument legt fest, welche ${de.risksAndOpportunities} ${organization} angeht, damit das ${de.ismsLong} (${de.isms}) erreicht, wofür es da ist, und welche Schritte dafür geplant sind. Es baut auf den Dokumenten ${context} und ${parties} auf.`,
    organizationMissing: `Name der ${de.organization}`,
    quoted: (title: string) => `„${title}“`,
    contextMissing: `Titel des Dokuments der Art „${de.context}“`,
    partiesMissing: `Titel des Dokuments der Art „${de.interestedParties}“`,
    information: `${de.risks} für Informationen`,
    informationText: `${de.risks} für die Informationen der ${de.organization} werden im ${de.riskRegister} in Isolator beurteilt und behandelt, nicht in diesem Dokument.`,
    above: (threshold: number, asOf: string) =>
      `${de.risks} über der ${de.acceptanceThreshold} von ${threshold}, Stand ${asOf}:`,
    noneAbove: (threshold: number, asOf: string) =>
      `Stand ${asOf} liegt kein ${de.risk} über der ${de.acceptanceThreshold} von ${threshold}.`,
    riskLine: (label: string, band: string, owner: string) =>
      `${label} (${band}), ${de.riskOwner}: ${owner}`,
    ownerMissing: de.riskOwner,
    registerEmpty: `die ${de.risks} für Informationen: das ${de.riskRegister} ist noch leer`,
    isms: `${de.risks} für das ${de.isms}`,
    ismsMissing: `was das ${de.isms} daran hindern könnte, zu erreichen, wofür es da ist`,
    opportunities: de.opportunities,
    opportunitiesMissing: `die ${de.opportunities} für das ${de.isms}`,
    actions: 'Geplante Schritte',
    actionLabel: 'Schritt',
    actionMissing: 'der Schritt',
    ownerLabel: de.owner,
    actionOwnerMissing: 'wer verantwortlich ist',
    checkLabel: 'Wie die Wirkung geprüft wird',
    checkMissing: 'wie die Wirkung geprüft wird',
    actionsMissing: `die geplanten Schritte zu diesen ${de.risksAndOpportunities}`,
  },
};

type Words = (typeof wording)[Language];

function informationRisks(w: Words, language: Language, records: DraftRecords, asOf: string): string[] {
  const threshold = records.riskCriteria?.acceptanceThreshold;
  if (threshold === undefined || records.risks.length === 0) return [gap(w.registerEmpty)];
  const above = records.risks.filter((risk) => risk.aboveThreshold);
  if (above.length === 0) return [w.noneAbove(threshold, asOf)];
  return [
    w.above(threshold, asOf),
    ...bullets(
      above.map((risk) =>
        w.riskLine(
          `${risk.ref} ${risk.title}`,
          RISK_BANDS[risk.residualBand ?? risk.band][language],
          memberName(records, risk.ownerId) ?? gap(w.ownerMissing),
        ),
      ),
    ),
  ];
}

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const reference = (title: string | undefined, missing: string) => (title ? w.quoted(title) : gap(missing));
  const context = reference(documentOf(records, 'organization_context')?.title, w.contextMissing);
  const parties = reference(documentOf(records, 'interested_parties')?.title, w.partiesMissing);
  const actions = rows(answers, 'actions');

  return compose([
    [heading(1, w.purpose), w.purposeText(organization, context, parties)],
    [
      heading(2, w.information),
      w.informationText,
      '',
      ...informationRisks(w, language, records, date(language, today)),
    ],
    [heading(3, w.isms), ...bulletsOrGap(lines(answers, 'ismsRisks'), w.ismsMissing)],
    [heading(4, w.opportunities), ...bulletsOrGap(lines(answers, 'opportunities'), w.opportunitiesMissing)],
    [
      heading(5, w.actions),
      ...(actions.length
        ? blocks(actions, [
            { id: 'action', label: w.actionLabel, missing: w.actionMissing },
            {
              id: 'owner',
              label: w.ownerLabel,
              missing: w.actionOwnerMissing,
              show: (id) => memberName(records, id),
            },
            { id: 'check', label: w.checkLabel, missing: w.checkMissing },
          ])
        : [gap(w.actionsMissing)]),
    ],
  ]);
}

export const risksAndOpportunities: DraftTemplate = {
  kind: 'risks_and_opportunities',
  needs: ['risks', 'documents'],
  questions: [
    {
      id: 'ismsRisks',
      type: 'lines',
      label: 'Risks to the ISMS itself',
      hint: 'What could keep the ISMS from working, one per line, such as “The only person who knows it leaves” or “No time for it in busy months”.',
    },
    {
      id: 'opportunities',
      type: 'lines',
      label: 'Opportunities for the ISMS',
      hint: 'One per line, such as “The certificate wins tenders” or “Moving to the cloud removes our server room”.',
    },
    {
      id: 'actions',
      type: 'table',
      label: 'Actions',
      hint: 'What is done about these risks and opportunities.',
      columns: [
        { id: 'action', type: 'text', label: 'Action' },
        { id: 'owner', type: 'member', label: 'Owner' },
        { id: 'check', type: 'text', label: 'How its effect is checked' },
      ],
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
