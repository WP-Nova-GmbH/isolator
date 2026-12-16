import { choice, lines, memberName, text } from '../answers';
import { bullets, compose, heading } from '../format';
import { gap } from '../gaps';
import { personalDataSuppliersOf } from '../records';
import { de } from '../terms';
import type { ChoiceOption, DraftInput, DraftTemplate, Language } from '../types';

// The legal, regulatory and contractual requirements on information security (4.2, A.5.31), and
// who keeps the list current. Isolator never names a law itself: it only suggests where one is
// likely, for the Member to keep or delete.

const CONTROL = 'A.5.31';

const intervals: readonly ChoiceOption[] = [
  { value: 'quarterly', label: 'Every quarter', wording: { en: 'every quarter', de: 'vierteljährlich' } },
  { value: 'half-yearly', label: 'Every six months', wording: { en: 'every six months', de: 'halbjährlich' } },
  { value: 'yearly', label: 'Every year', wording: { en: 'once a year', de: 'jährlich' } },
];

const wording = {
  en: {
    title: 'Legal and contractual requirements',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document lists the laws, regulations and contracts that set requirements for the information security of ${organization}, and says who keeps the list current.`,
    organizationMissing: 'the organization’s name',
    soaApplies: `The Statement of Applicability marks control ${CONTROL} as applicable. This document is its record.`,
    soaDoesNotApply: `The Statement of Applicability marks control ${CONTROL} as not applicable.`,
    soaMissing: `whether control ${CONTROL} applies in the Statement of Applicability`,
    laws: 'Laws and regulations',
    lawsMissing: 'the laws and regulations that apply',
    personalDataHint: (names: string) =>
      `Suggestion, keep or delete: these Suppliers handle personal data for the organization, so data protection law is likely to apply: ${names}.`,
    contracts: 'Contractual obligations',
    contractsMissing: 'the security obligations in contracts with customers and others',
    certifications: 'Certifications customers require',
    certificationsMissing: 'the certifications or attestations customers require, or that there are none',
    upkeep: 'Keeping this list current',
    upkeepText: (who: string, interval: string) =>
      `${who} keeps this list current. It is reviewed ${interval}, and whenever a new law, contract or customer requirement comes up.`,
    whoMissing: 'who',
    intervalMissing: 'how often',
  },
  de: {
    title: de.legalRequirements,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument nennt die Gesetze, Vorschriften und Verträge, aus denen sich ${de.requirements} an die Informationssicherheit von ${organization} ergeben, und wer diese Liste aktuell hält.`,
    organizationMissing: `Name der ${de.organization}`,
    soaApplies: `In der ${de.soa} ist die ${de.control} ${CONTROL} als anwendbar markiert. Dieses Dokument ist ihr Nachweis.`,
    soaDoesNotApply: `In der ${de.soa} ist die ${de.control} ${CONTROL} als nicht anwendbar markiert.`,
    soaMissing: `ob die ${de.control} ${CONTROL} in der ${de.soa} anwendbar ist`,
    laws: de.laws,
    lawsMissing: 'welche Gesetze und Vorschriften gelten',
    personalDataHint: (names: string) =>
      `Vorschlag, behalten oder löschen: Diese ${de.suppliers} verarbeiten ${de.personalData} für die ${de.organization}, daher gilt voraussichtlich Datenschutzrecht: ${names}.`,
    contracts: de.contractualObligations,
    contractsMissing: 'Sicherheitspflichten aus Verträgen mit Kunden und anderen',
    certifications: `${de.certifications}, die Kunden verlangen`,
    certificationsMissing: `${de.certifications} oder Testate, die Kunden verlangen, oder dass es keine gibt`,
    upkeep: 'Pflege dieser Liste',
    upkeepText: (who: string, interval: string) =>
      `${who} hält diese Liste aktuell. Sie wird ${interval} geprüft und außerdem, sobald ein neues Gesetz, ein neuer Vertrag oder eine neue Kundenanforderung hinzukommt.`,
    whoMissing: 'wer',
    intervalMissing: 'wie oft',
  },
};

function write(language: Language, { records, answers }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const list = (items: string[], missing: string) => (items.length ? bullets(items) : [gap(missing)]);

  const entry = records.soa.find((soaEntry) => soaEntry.ref === CONTROL);
  const soa = entry ? (entry.applicable ? w.soaApplies : w.soaDoesNotApply) : gap(w.soaMissing);

  const handlers = personalDataSuppliersOf(records).map((supplier) => supplier.name);
  const laws = list(lines(answers, 'laws'), w.lawsMissing);
  if (handlers.length) laws.push('', w.personalDataHint(handlers.join(', ')));

  const who = memberName(records, text(answers, 'keeper')) ?? gap(w.whoMissing);
  const interval = choice(answers, 'interval', intervals)?.wording[language] ?? gap(w.intervalMissing);

  return compose([
    [heading(1, w.purpose), w.purposeText(organization), soa],
    [heading(2, w.laws), ...laws],
    [heading(3, w.contracts), ...list(lines(answers, 'contracts'), w.contractsMissing)],
    [heading(4, w.certifications), ...list(lines(answers, 'certifications'), w.certificationsMissing)],
    [heading(5, w.upkeep), w.upkeepText(who, interval)],
  ]);
}

export const legalRequirements: DraftTemplate = {
  kind: 'legal_requirements',
  needs: ['suppliers', 'soa'],
  questions: [
    {
      id: 'laws',
      type: 'lines',
      label: 'Laws and regulations that apply',
      hint: 'One per line, such as data protection law, IT security law or rules for your sector.',
    },
    {
      id: 'contracts',
      type: 'lines',
      label: 'Security obligations in contracts',
      hint: 'One per line, such as “Customer contracts: report security incidents within 24 hours”.',
    },
    {
      id: 'certifications',
      type: 'lines',
      label: 'Certifications or attestations customers require',
      hint: 'One per line. Write “None” if there are none.',
    },
    { id: 'keeper', type: 'member', label: 'Who keeps this list current?' },
    { id: 'interval', type: 'choice', label: 'How often is it reviewed?', options: intervals },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
