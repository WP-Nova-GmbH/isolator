import { roleDescriptions, roleLabels, type Role } from '@/lib/members';
import { lines, memberName, rows, text } from '../answers';
import { blocks, bullets, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { membersByRole, ownershipOf, unownedOf } from '../records';
import { de } from '../terms';
import type { DraftInput, DraftRecords, DraftTemplate, Language } from '../types';

// Roles, responsibilities and authorities (5.3): who leads the ISMS and reports on it, what each
// Member may do in Isolator, and who owns which risks, assets, controls and Suppliers. Nothing
// owned by nobody is left out: it is listed with a gap.

/** What each Role may do in Isolator. English as the interface says it; German in our words. */
const roleRights: Record<Language, Record<Role, string>> = {
  en: roleDescriptions,
  de: {
    administrator: `Kann alles, was die Rolle „${roleLabels.editor}“ kann, und verwaltet ${de.members} und Einstellungen.`,
    editor: 'Legt Aufzeichnungen an, ändert sie und gibt Bestätigungen.',
    reviewer: 'Liest alles und gibt Bestätigungen, ändert aber keine Aufzeichnungen.',
    auditor: 'Liest alles, ändert nichts und ist für nichts verantwortlich.',
  },
};

const wording = {
  en: {
    title: 'Roles and responsibilities',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document sets out who is responsible for what in the information security management system (ISMS) of ${organization}, and what each person may do in Isolator, where the ISMS is kept.`,
    organizationMissing: 'the organization’s name',
    management: 'Management',
    managementText: (organization: string) => `The management of ${organization}:`,
    managementMissing: 'who the management is',
    managementDuties:
      'It approves the information security policy, provides what the ISMS needs, and makes sure the roles in this document are filled and known.',
    ismsRoles: 'ISMS roles',
    roleLabel: 'Role',
    memberLabel: 'Person',
    dutiesLabel: 'Responsible for',
    lead: 'Information security officer',
    leadDuties:
      'running the ISMS day to day: the risk assessment, the Statement of Applicability, the Documents and the internal audits',
    leadMissing: 'who leads the ISMS',
    reporter: 'Reporting to the management',
    reporterDuties:
      'telling the management how the ISMS performs, at each management review and whenever something significant happens',
    reporterMissing: 'who reports to the management',
    deputies: 'Deputies:',
    deputyLabel: 'Deputy',
    deputyRoleMissing: 'the role',
    deputyMissing: 'the deputy',
    deputiesMissing: 'the deputies for these roles, or that there are none',
    isolator: 'Roles in Isolator',
    isolatorText: (asOf: string) => `As of ${asOf}:`,
    rightsLabel: 'Rights',
    isolatorMissing: 'who works on the ISMS in Isolator',
    owners: 'Owners',
    ownersText: (asOf: string) => `From the records in Isolator, as of ${asOf}:`,
    risks: 'Risks',
    assets: 'Assets, as business owner',
    technicalAssets: 'Assets, as technical owner',
    controls: 'Controls in the Statement of Applicability',
    suppliers: 'Suppliers',
    unowned: 'Nobody owns these yet:',
    asset: 'asset',
    supplier: 'Supplier',
    unownedMissing: 'who owns it',
    ownersMissing: 'who owns the risks, assets, controls and Suppliers',
  },
  de: {
    title: de.roles,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument legt fest, wer im ${de.ismsLong} (${de.isms}) von ${organization} wofür verantwortlich ist. Außerdem nennt es, was jede Person in Isolator tun darf, wo das ${de.isms} geführt wird.`,
    organizationMissing: `Name der ${de.organization}`,
    management: de.management,
    managementText: (organization: string) => `Die ${de.management} von ${organization}:`,
    managementMissing: `wer die ${de.management} ist`,
    managementDuties: `Sie gibt die ${de.policy} frei, stellt bereit, was das ${de.isms} braucht, und sorgt dafür, dass die Rollen in diesem Dokument besetzt und bekannt sind.`,
    ismsRoles: `Rollen im ${de.isms}`,
    roleLabel: de.role,
    memberLabel: 'Person',
    dutiesLabel: 'Verantwortlich für',
    lead: de.securityOfficer,
    leadDuties: `den laufenden Betrieb des ${de.isms}: ${de.riskAssessment}, ${de.soa}, Dokumente und interne Audits`,
    leadMissing: `wer das ${de.isms} leitet`,
    reporter: `Berichterstattung an die ${de.management}`,
    reporterDuties: `die Berichte darüber, wie gut das ${de.isms} funktioniert: bei jeder ${de.managementReview} und sobald etwas Wesentliches geschieht`,
    reporterMissing: `wer an die ${de.management} berichtet`,
    deputies: `${de.deputies}:`,
    deputyLabel: de.deputy,
    deputyRoleMissing: 'die Rolle',
    deputyMissing: 'wer vertritt',
    deputiesMissing: 'wer diese Rollen vertritt, oder dass es keine Vertretung gibt',
    isolator: 'Rollen in Isolator',
    isolatorText: (asOf: string) => `Stand ${asOf}:`,
    rightsLabel: 'Rechte',
    isolatorMissing: `wer in Isolator am ${de.isms} arbeitet`,
    owners: 'Verantwortliche',
    ownersText: (asOf: string) => `Aus den Aufzeichnungen in Isolator, Stand ${asOf}:`,
    risks: de.risks,
    assets: `${de.assets}, ${de.businessOwner}`,
    technicalAssets: `${de.assets}, ${de.technicalOwner}`,
    controls: `${de.controls} in der ${de.soa}`,
    suppliers: de.suppliers,
    unowned: 'Dafür ist noch niemand verantwortlich:',
    asset: de.asset,
    supplier: de.supplier,
    unownedMissing: 'wer verantwortlich ist',
    ownersMissing: `wer für Risiken, ${de.assets}, ${de.controls} und ${de.suppliers} verantwortlich ist`,
  },
};

type Words = (typeof wording)[Language];

function owners(w: Words, records: DraftRecords, asOf: string): string[] {
  const riskLabel = (ref: string) => {
    const risk = records.risks.find((entry) => entry.ref === ref);
    return risk ? `${risk.ref} ${risk.title}` : ref;
  };
  const owned = ownershipOf(records).flatMap((entry) => [
    `- ${entry.member.name}`,
    ...(
      [
        [w.risks, entry.risks.map(riskLabel)],
        [w.assets, entry.assets],
        [w.technicalAssets, entry.technicalAssets],
        [w.controls, entry.controls],
        [w.suppliers, entry.suppliers],
      ] as const
    ).flatMap(([label, items]) => (items.length ? [`  ${label}: ${items.join(', ')}`] : [])),
  ]);
  const unowned = unownedOf(records);
  const nobody = [
    ...unowned.assets.map((name) => `- ${name} (${w.asset}): ${gap(w.unownedMissing)}`),
    ...unowned.suppliers.map((name) => `- ${name} (${w.supplier}): ${gap(w.unownedMissing)}`),
  ];
  if (!owned.length && !nobody.length) return [gap(w.ownersMissing)];
  return [
    w.ownersText(asOf),
    ...owned,
    ...(nobody.length ? ['', w.unowned, ...nobody] : []),
  ];
}

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const asOf = date(language, today);
  const name = (id: string | undefined) => memberName(records, id);

  const management = lines(answers, 'management');
  const roleBlock = (role: string, memberId: string | undefined, missing: string, duties: string) => [
    `- ${w.roleLabel}: ${role}`,
    `  ${w.memberLabel}: ${name(memberId) ?? gap(missing)}`,
    `  ${w.dutiesLabel}: ${duties}`,
  ];

  const deputies = rows(answers, 'deputies');
  const byRole = membersByRole(records);

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.management),
      ...(management.length
        ? [w.managementText(organization), ...bullets(management)]
        : [gap(w.managementMissing)]),
      w.managementDuties,
    ],
    [
      heading(3, w.ismsRoles),
      ...roleBlock(w.lead, text(answers, 'lead'), w.leadMissing, w.leadDuties),
      ...roleBlock(w.reporter, text(answers, 'reporter'), w.reporterMissing, w.reporterDuties),
      '',
      w.deputies,
      ...(deputies.length
        ? blocks(deputies, [
            { id: 'role', label: w.roleLabel, missing: w.deputyRoleMissing },
            { id: 'deputy', label: w.deputyLabel, missing: w.deputyMissing, show: name },
          ])
        : [gap(w.deputiesMissing)]),
    ],
    [
      heading(4, w.isolator),
      ...(byRole.length
        ? [
            w.isolatorText(asOf),
            ...byRole.flatMap(({ role, members }) => [
              `- ${roleLabels[role]}: ${members.map((member) => member.name).join(', ')}`,
              `  ${w.rightsLabel}: ${roleRights[language][role]}`,
            ]),
          ]
        : [gap(w.isolatorMissing)]),
    ],
    [heading(5, w.owners), ...owners(w, records, asOf)],
  ]);
}

export const roles: DraftTemplate = {
  kind: 'roles',
  needs: ['risks', 'assets', 'soa', 'suppliers'],
  questions: [
    {
      id: 'management',
      type: 'lines',
      label: 'Who is the management?',
      hint: 'One person per line, with their position, such as “Jana Schulz, Managing Director”.',
    },
    { id: 'lead', type: 'member', label: 'Who leads the ISMS?' },
    {
      id: 'reporter',
      type: 'member',
      label: 'Who reports to the management on how the ISMS performs?',
    },
    {
      id: 'deputies',
      type: 'table',
      label: 'Deputies',
      hint: 'Who stands in for whom, such as a deputy for the information security officer.',
      columns: [
        { id: 'role', type: 'text', label: 'Role' },
        { id: 'deputy', type: 'member', label: 'Deputy' },
      ],
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
