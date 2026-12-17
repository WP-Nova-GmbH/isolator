import { assetTypeLabels } from '@/lib/assets';
import { lines, rows, yesNo } from '../answers';
import { blocks, bullets, bulletsOrGap, compose, date, heading, yesNoAndDetails } from '../format';
import { gap } from '../gaps';
import { assetCountsOf, sitesOf } from '../records';
import { assetTypesDe, de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// The scope of the ISMS (4.3): the legal entities, sites, units and processes it covers, the assets
// and Suppliers it rests on, and what it leaves out, each exclusion with its reason.

const wording = {
  en: {
    title: 'Scope of the ISMS',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document sets out what the information security management system (ISMS) of ${organization} covers, and what it leaves out.`,
    organizationMissing: 'the organization’s name',
    legalEntities: 'Legal entities',
    legalEntitiesMissing: 'the legal entities the ISMS covers',
    sites: 'Sites',
    sitesMissing: 'the sites the ISMS covers',
    units: 'Units and processes',
    unitsMissing: 'the units and processes the ISMS covers',
    assets: 'Information and assets',
    assetsText: (on: string) => `The ISMS covers the assets recorded in Isolator, as of ${on}:`,
    assetsMissing: 'the information and assets the ISMS covers',
    assetType: assetTypeLabels,
    interfaces: 'Interfaces and dependencies',
    interfacesText: (organization: string) =>
      `The ISMS relies on these Suppliers for what they provide to ${organization}:`,
    interfacesMissing: 'the Suppliers the ISMS relies on, or that there are none',
    exclusions: 'Exclusions',
    noExclusions: 'Nothing within the legal entities and sites above is left out of the ISMS.',
    exclusionsMissing: 'whether anything is left out of the ISMS, and why',
    whatIsExcluded: 'what is left out of the ISMS, and why',
    exclusionsContradicted: 'whether these exclusions apply, as the answer was that nothing is left out',
    exclusion: { label: 'Exclusion', missing: 'what is left out' },
    reason: { label: 'Reason', missing: 'why it is left out' },
  },
  de: {
    title: `${de.scope} des ${de.isms}`,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument legt fest, was das ${de.ismsLong} (${de.isms}) von ${organization} umfasst und was nicht.`,
    organizationMissing: `Name der ${de.organization}`,
    legalEntities: de.legalEntities,
    legalEntitiesMissing: `${de.legalEntities}, die das ${de.isms} umfasst`,
    sites: de.sites,
    sitesMissing: `${de.sites}, die das ${de.isms} umfasst`,
    units: de.units,
    unitsMissing: `${de.units}, die das ${de.isms} umfasst`,
    assets: `Informationen und ${de.assets}`,
    assetsText: (on: string) =>
      `Das ${de.isms} umfasst die in Isolator erfassten ${de.assets}, Stand ${on}:`,
    assetsMissing: `Informationen und ${de.assets}, die das ${de.isms} umfasst`,
    assetType: assetTypesDe,
    interfaces: de.interfaces,
    interfacesText: (organization: string) =>
      `Das ${de.isms} stützt sich auf diese ${de.suppliers} und auf das, was sie für ${organization} leisten:`,
    interfacesMissing: `${de.suppliers}, auf die sich das ${de.isms} stützt, oder dass es keine gibt`,
    exclusions: de.exclusions,
    noExclusions: `Nichts von dem, was oben unter „${de.legalEntities}“ und „${de.sites}“ steht, ist vom ${de.isms} ausgenommen.`,
    exclusionsMissing: `ob etwas vom ${de.isms} ausgenommen ist, und warum`,
    whatIsExcluded: `was vom ${de.isms} ausgenommen ist, und warum`,
    exclusionsContradicted: `ob diese ${de.exclusions} gelten, da die Antwort war, dass nichts ausgenommen ist`,
    exclusion: { label: de.exclusion, missing: 'was ausgenommen ist' },
    reason: { label: de.reason, missing: 'warum es ausgenommen ist' },
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName.trim() || gap(w.organizationMissing);

  const counts = assetCountsOf(records);
  const assets = counts.length
    ? [w.assetsText(date(language, today)), ...bullets(counts.map(({ type, count }) => `${w.assetType[type]}: ${count}`))]
    : [gap(w.assetsMissing)];

  const suppliers = records.suppliers.map((supplier) =>
    supplier.provides ? `${supplier.name}: ${supplier.provides}` : supplier.name,
  );
  const interfaces = suppliers.length
    ? [w.interfacesText(organization), ...bullets(suppliers)]
    : [gap(w.interfacesMissing)];

  // An empty table could mean "nothing" or "not answered yet", so the yes/no question decides.
  const exclusions = yesNoAndDetails(
    yesNo(answers, 'hasExclusions'),
    blocks(rows(answers, 'exclusions'), [
      { id: 'exclusion', ...w.exclusion },
      { id: 'reason', ...w.reason },
    ]),
    { no: w.noExclusions, missing: w.exclusionsMissing, yesMissing: w.whatIsExcluded, contradicted: w.exclusionsContradicted },
  );

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [heading(2, w.legalEntities), ...bulletsOrGap(lines(answers, 'legalEntities'), w.legalEntitiesMissing)],
    [heading(3, w.sites), ...bulletsOrGap(lines(answers, 'sites'), w.sitesMissing)],
    [heading(4, w.units), ...bulletsOrGap(lines(answers, 'units'), w.unitsMissing)],
    [heading(5, w.assets), ...assets],
    [heading(6, w.interfaces), ...interfaces],
    [heading(7, w.exclusions), ...exclusions],
  ]);
}

export const scope: DraftTemplate = {
  kind: 'scope',
  needs: ['assets', 'suppliers'],
  questions: [
    {
      id: 'legalEntities',
      type: 'lines',
      label: 'Legal entities the ISMS covers',
      hint: 'One per line.',
      prefill: ({ records }) => (records.organizationName ? [records.organizationName] : undefined),
    },
    {
      id: 'sites',
      type: 'lines',
      label: 'Sites',
      hint: 'One per line. Filled in from your assets’ locations.',
      prefill: ({ records }) => sitesOf(records),
    },
    {
      id: 'units',
      type: 'lines',
      label: 'Units and processes in scope',
      hint: 'One per line, such as “Software development” or “Customer support”.',
    },
    {
      id: 'hasExclusions',
      type: 'yesNo',
      label: 'Is anything within these entities and sites left out of the ISMS?',
    },
    {
      id: 'exclusions',
      type: 'table',
      label: 'What is left out, and why',
      columns: [
        { id: 'exclusion', type: 'text', label: 'Left out' },
        { id: 'reason', type: 'text', label: 'Reason' },
      ],
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
