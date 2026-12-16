import { rows, text, yesNo } from '../answers';
import { blocks, bullets, compose, date, heading, yesNoAndDetails } from '../format';
import { gap } from '../gaps';
import { de } from '../terms';
import type { ChoiceOption, Column, DraftInput, DraftTemplate, Language, Question } from '../types';

// The interested parties (4.2): who has a stake in the organization's information security, what
// each requires, and which of those requirements the ISMS takes on. Suppliers come from the
// register; the other groups from the Member.

const addressed: readonly ChoiceOption[] = [
  { value: 'yes', label: 'Yes', wording: { en: 'Yes', de: 'Ja' } },
  { value: 'partly', label: 'Partly', wording: { en: 'Partly', de: 'Teilweise' } },
  { value: 'no', label: 'No', wording: { en: 'No', de: 'Nein' } },
];

const columns: readonly Column[] = [
  { id: 'party', type: 'text', label: 'Party' },
  { id: 'requirements', type: 'text', label: 'What they require' },
  { id: 'addressed', type: 'choice', label: 'Addressed through the ISMS?', options: addressed },
];

type Group = 'customers' | 'staff' | 'owners' | 'authorities' | 'others';

const groups: { id: Group; label: string; hint: string; required: boolean }[] = [
  {
    id: 'customers',
    label: 'Customers and what they expect of your information security',
    hint: 'One row per customer group, such as “Enterprise customers: ISO 27001 certificate, breach notice within 24 hours”.',
    required: true,
  },
  { id: 'staff', label: 'Staff', hint: 'Employees, freelancers, works council.', required: true },
  { id: 'owners', label: 'Owners', hint: 'Shareholders, a parent company or investors.', required: true },
  {
    id: 'authorities',
    label: 'Authorities and regulators',
    hint: 'Such as the data protection authority or a regulator for your sector.',
    required: true,
  },
  { id: 'others', label: 'Other interested parties, if any', hint: 'Such as insurers, partners or banks.', required: false },
];

const wording = {
  en: {
    title: 'Interested parties',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document lists the parties with a stake in the information security of ${organization}, what each of them requires, and whether the information security management system (ISMS) addresses it.`,
    organizationMissing: 'the organization’s name',
    group: {
      customers: 'Customers',
      staff: 'Staff',
      owners: 'Owners',
      authorities: 'Authorities and regulators',
      others: 'Other interested parties',
    } satisfies Record<Group, string>,
    groupMissing: {
      customers: 'the customer groups and what they expect',
      staff: 'what staff require',
      owners: 'the owners and what they require',
      authorities: 'the authorities and regulators, and what they require',
      others: '',
    } satisfies Record<Group, string>,
    fields: {
      party: { label: 'Party', missing: 'who' },
      requirements: { label: 'Requires', missing: 'what they require' },
      addressed: { label: 'Addressed through the ISMS', missing: 'whether the ISMS addresses it' },
    },
    suppliers: 'Suppliers',
    suppliersText: (on: string) => `From the Supplier register, as of ${on}:`,
    personalData: 'handles personal data',
    suppliersMissing: 'the Suppliers, or that there are none',
    climate: 'Climate-related requirements',
    noClimate: 'None of these parties has requirements related to climate change.',
    climateWhichMissing: 'which climate-related requirements, and whose',
    climateMissing: 'whether any party has climate-related requirements',
    climateContradicted: 'whether these requirements apply, as the answer was that no party has climate-related ones',
  },
  de: {
    title: de.interestedParties,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument nennt die Parteien, die ein Interesse an der Informationssicherheit von ${organization} haben, ihre ${de.requirements} und ob das ${de.ismsLong} (${de.isms}) sie berücksichtigt.`,
    organizationMissing: `Name der ${de.organization}`,
    group: {
      customers: de.customers,
      staff: de.staff,
      owners: de.owners,
      authorities: `${de.authorities} und Aufsichtsstellen`,
      others: de.otherInterestedParties,
    } satisfies Record<Group, string>,
    groupMissing: {
      customers: 'Kundengruppen und ihre Erwartungen',
      staff: `${de.staff} und ihre ${de.requirements}`,
      owners: `${de.owners} und ihre ${de.requirements}`,
      authorities: `${de.authorities} und Aufsichtsstellen und ihre ${de.requirements}`,
      others: '',
    } satisfies Record<Group, string>,
    fields: {
      party: { label: de.interestedParty, missing: 'wer' },
      requirements: { label: de.requirements, missing: `welche ${de.requirements}` },
      addressed: { label: `Im ${de.isms} berücksichtigt`, missing: `ob das ${de.isms} sie berücksichtigt` },
    },
    suppliers: de.suppliers,
    suppliersText: (on: string) => `Aus dem ${de.supplierRegister}, Stand ${on}:`,
    personalData: `verarbeitet ${de.personalData}`,
    suppliersMissing: `${de.suppliers}, oder dass es keine gibt`,
    climate: `${de.requirements} zum ${de.climateChange}`,
    noClimate: `Keine dieser Parteien hat ${de.requirements} zum ${de.climateChange}.`,
    climateWhichMissing: `welche ${de.requirements} zum ${de.climateChange}, und von wem`,
    climateMissing: `ob eine Partei ${de.requirements} zum ${de.climateChange} hat`,
    climateContradicted: `ob diese ${de.requirements} gelten, da die Antwort war, dass keine Partei welche zum ${de.climateChange} hat`,
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const fields = [
    { id: 'party', ...w.fields.party },
    { id: 'requirements', ...w.fields.requirements },
    {
      id: 'addressed',
      ...w.fields.addressed,
      show: (value: string) => addressed.find((option) => option.value === value)?.wording[language],
    },
  ];

  const sections = groups.flatMap(({ id, required }) => {
    const answered = rows(answers, id);
    if (answered.length === 0 && !required) return [];
    return [{ title: w.group[id], body: answered.length ? blocks(answered, fields) : [gap(w.groupMissing[id])] }];
  });

  const suppliers = records.suppliers.map((supplier) =>
    [supplier.name, supplier.provides, supplier.handlesPersonalData ? w.personalData : '']
      .filter(Boolean)
      .join(', '),
  );
  sections.push({
    title: w.suppliers,
    body: suppliers.length ? [w.suppliersText(date(language, today)), ...bullets(suppliers)] : [gap(w.suppliersMissing)],
  });

  const which = text(answers, 'climateWhich');
  sections.push({
    title: w.climate,
    body: yesNoAndDetails(yesNo(answers, 'climate'), which ? [which] : [], {
      no: w.noClimate,
      missing: w.climateMissing,
      yesMissing: w.climateWhichMissing,
      contradicted: w.climateContradicted,
    }),
  });

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    ...sections.map(({ title, body }, index) => [heading(index + 2, title), ...body]),
  ]);
}

export const interestedParties: DraftTemplate = {
  kind: 'interested_parties',
  needs: ['suppliers'],
  questions: [
    ...groups.map(
      ({ id, label, hint }): Question => ({ id, type: 'table', label, hint, columns }),
    ),
    { id: 'climate', type: 'yesNo', label: 'Does any of them have requirements related to climate change?' },
    {
      id: 'climateWhich',
      type: 'longText',
      label: 'If so, which, and whose?',
      hint: 'Such as customers asking for an emissions report, or an insurer asking about flood risk.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
