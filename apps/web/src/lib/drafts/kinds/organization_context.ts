import { assetTypeLabels } from '@/lib/assets';
import { lines, text, yesNo } from '../answers';
import { bullets, bulletsOrGap, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { assetCountsOf, criticalSuppliersOf, sitesOf } from '../records';
import { assetTypesDe, de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// The organization's context (4.1): what it does, and the internal and external issues, climate
// change among them, that bear on what its ISMS has to achieve. Records add where it works, what it
// keeps and whom it relies on.

const wording = {
  en: {
    title: 'Organizational context',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document describes ${organization} and the internal and external issues that affect what its information security management system (ISMS) has to achieve.`,
    organizationMissing: 'the organization’s name',
    organization: 'The organization',
    businessMissing: 'what the organization does: its products or services, customers and markets',
    recordsText: (on: string) => `From its records in Isolator, as of ${on}:`,
    sites: (list: string) => `Sites: ${list}`,
    assets: (total: number, list: string) => `Assets: ${total} (${list})`,
    suppliers: (total: number) => `Suppliers: ${total}`,
    critical: (list: string) => `, of them critical: ${list}`,
    recordsMissing: 'the organization’s sites, assets and Suppliers',
    assetType: assetTypeLabels,
    internal: 'Internal issues',
    internalMissing: 'the internal issues that affect information security',
    external: 'External issues',
    externalMissing: 'the external issues that affect information security',
    climate: 'Climate change',
    climateRelevant: (organization: string) =>
      `Climate change is a relevant issue for ${organization}.`,
    climateNotRelevant: (organization: string) =>
      `Climate change is not a relevant issue for ${organization}.`,
    climateWhyMissing: 'why',
    climateMissing: 'whether climate change is a relevant issue, and why',
    climateWhetherMissing: 'whether climate change is a relevant issue',
  },
  de: {
    title: de.context,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument beschreibt ${organization} und die internen und externen Themen, die beeinflussen, was das ${de.ismsLong} (${de.isms}) erreichen muss.`,
    organizationMissing: `Name der ${de.organization}`,
    organization: `Die ${de.organization}`,
    businessMissing: `was die ${de.organization} tut: Produkte oder Dienstleistungen, ${de.customers} und Märkte`,
    recordsText: (on: string) => `Aus den Aufzeichnungen in Isolator, Stand ${on}:`,
    sites: (list: string) => `${de.sites}: ${list}`,
    assets: (total: number, list: string) => `${de.assets}: ${total} (${list})`,
    suppliers: (total: number) => `${de.suppliers}: ${total}`,
    critical: (list: string) => `, davon kritisch: ${list}`,
    recordsMissing: `${de.sites}, ${de.assets} und ${de.suppliers} der ${de.organization}`,
    assetType: assetTypesDe,
    internal: de.internalIssues,
    internalMissing: 'interne Themen, die die Informationssicherheit beeinflussen',
    external: de.externalIssues,
    externalMissing: 'externe Themen, die die Informationssicherheit beeinflussen',
    climate: de.climateChange,
    climateRelevant: (organization: string) =>
      `Der ${de.climateChange} ist für ${organization} ein relevantes Thema.`,
    climateNotRelevant: (organization: string) =>
      `Der ${de.climateChange} ist für ${organization} kein relevantes Thema.`,
    climateWhyMissing: 'warum',
    climateMissing: `ob der ${de.climateChange} ein relevantes Thema ist, und warum`,
    climateWhetherMissing: `ob der ${de.climateChange} ein relevantes Thema ist`,
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);

  const sites = sitesOf(records);
  const counts = assetCountsOf(records);
  const critical = criticalSuppliersOf(records).map((supplier) => supplier.name);
  const facts = [
    sites.length ? w.sites(sites.join(', ')) : null,
    counts.length
      ? w.assets(
          records.assets.length,
          counts.map(({ type, count }) => `${w.assetType[type]} ${count}`).join(', '),
        )
      : null,
    records.suppliers.length
      ? w.suppliers(records.suppliers.length) + (critical.length ? w.critical(critical.join(', ')) : '')
      : null,
  ].filter((fact): fact is string => fact !== null);

  const relevant = yesNo(answers, 'climate');
  const why = text(answers, 'climateWhy');
  // A reason given without the yes or no is kept: the gap asks only for the yes or no.
  const climate =
    relevant === undefined
      ? why
        ? [gap(w.climateWhetherMissing), why]
        : [gap(w.climateMissing)]
      : [relevant ? w.climateRelevant(organization) : w.climateNotRelevant(organization), why ?? gap(w.climateWhyMissing)];

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.organization),
      text(answers, 'business') ?? gap(w.businessMissing),
      ...(facts.length ? ['', w.recordsText(date(language, today)), ...bullets(facts)] : ['', gap(w.recordsMissing)]),
    ],
    [heading(3, w.internal), ...bulletsOrGap(lines(answers, 'internal'), w.internalMissing)],
    [heading(4, w.external), ...bulletsOrGap(lines(answers, 'external'), w.externalMissing)],
    [heading(5, w.climate), ...climate],
  ]);
}

export const organizationContext: DraftTemplate = {
  kind: 'organization_context',
  needs: ['assets', 'suppliers'],
  questions: [
    {
      id: 'business',
      type: 'longText',
      label: 'What does the organization do?',
      hint: 'Its products or services, customers and markets, in a few sentences.',
    },
    {
      id: 'internal',
      type: 'lines',
      label: 'Internal issues that affect information security',
      hint: 'One per line, such as a small IT team, remote work or planned growth.',
    },
    {
      id: 'external',
      type: 'lines',
      label: 'External issues that affect information security',
      hint: 'One per line, such as customer demands, new regulation, attacks on your sector or market changes.',
    },
    { id: 'climate', type: 'yesNo', label: 'Is climate change a relevant issue for the organization?' },
    {
      id: 'climateWhy',
      type: 'longText',
      label: 'Why, or why not?',
      hint: 'For example, whether extreme weather or energy shortages could affect your sites, Suppliers or services.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
