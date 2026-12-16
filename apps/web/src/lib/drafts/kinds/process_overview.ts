import type { DocumentKind } from '@isolator/document-kinds';
import { lines, memberName, rows } from '../answers';
import { bullets, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { de } from '../terms';
import type { ChoiceOption, DraftInput, DraftRecords, DraftTemplate, Language, Row, Wording } from '../types';

// The ISMS processes (4.4) as Isolator runs them: what each one is, who owns it, where its records
// are kept, and how far it has got. The interface names stay English, as the interface is.

type ProcessId =
  | 'risk'
  | 'soa'
  | 'documents'
  | 'incidents'
  | 'nonconformities'
  | 'suppliers'
  | 'audit'
  | 'review';

interface Process {
  id: ProcessId;
  name: Wording;
  /** Where in Isolator its records are: the name of the page. */
  page: string;
}

const processes: readonly Process[] = [
  { id: 'risk', name: { en: 'Risk assessment and treatment', de: `${de.riskAssessment} und ${de.riskTreatment}` }, page: 'Risks' },
  { id: 'soa', name: { en: 'Statement of Applicability', de: de.soa }, page: 'Statement of Applicability' },
  { id: 'documents', name: { en: 'Document control', de: de.documentControl }, page: 'Documents' },
  { id: 'incidents', name: { en: 'Incident management', de: de.incidentManagement }, page: 'Incidents' },
  { id: 'nonconformities', name: { en: 'Nonconformities and corrective action', de: `${de.nonconformities} und ${de.correctiveActions}` }, page: 'Nonconformities' },
  { id: 'suppliers', name: { en: 'Supplier management', de: de.supplierManagement }, page: 'Suppliers' },
  { id: 'audit', name: { en: 'Internal audit', de: de.internalAudit }, page: 'Documents' },
  { id: 'review', name: { en: 'Management review', de: de.managementReview }, page: 'Documents' },
];

const processOptions: readonly ChoiceOption[] = processes.map(({ id, name }) => ({
  value: id,
  label: name.en,
  wording: name,
}));

const auditKinds: readonly DocumentKind[] = ['audit_programme', 'internal_audit_report'];

const wording = {
  en: {
    title: 'ISMS processes',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document gives an overview of the processes of the information security management system (ISMS) of ${organization}: who owns each one, and where its records are kept. The ISMS is run in Isolator.`,
    organizationMissing: 'the organization’s name',
    processes: 'Processes',
    processesText: (on: string) => `As of ${on}:`,
    owner: 'Owner',
    ownerMissing: 'who owns this process',
    processMissing: 'which process',
    records: (page: string) => `Records: Isolator, ${page}`,
    status: 'Status',
    notStarted: 'not started yet',
    nextAssessment: (on: string) => `next Risk assessment due ${on}`,
    controlsApply: (applicable: number, total: number) => `${applicable} of ${total} controls apply`,
    documentsKept: (total: number, inForce: number) => `${total} Documents, ${inForce} of them in force`,
    documentTitles: (titles: string) => `Documents: ${titles}`,
    business: 'Business processes the ISMS works with',
    businessMissing: 'the business processes the ISMS works with',
  },
  de: {
    title: de.processes,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument gibt einen Überblick über die Prozesse im ${de.ismsLong} (${de.isms}) von ${organization}: wer für jeden verantwortlich ist und wo seine Aufzeichnungen liegen. Das ${de.isms} wird in Isolator geführt.`,
    organizationMissing: `Name der ${de.organization}`,
    processes: 'Prozesse',
    processesText: (on: string) => `Stand ${on}:`,
    owner: de.owner,
    ownerMissing: 'wer für diesen Prozess verantwortlich ist',
    processMissing: 'welcher Prozess',
    records: (page: string) => `Aufzeichnungen: Isolator, Bereich „${page}“`,
    status: 'Stand',
    notStarted: 'noch nicht begonnen',
    nextAssessment: (on: string) => `nächste ${de.riskAssessment} fällig am ${on}`,
    controlsApply: (applicable: number, total: number) => `${applicable} von ${total} ${de.controls} sind anwendbar`,
    documentsKept: (total: number, inForce: number) => `${total} ${de.documents}, davon ${inForce} in Kraft`,
    documentTitles: (titles: string) => `${de.documents}: ${titles}`,
    business: `${de.businessProcesses}, mit denen das ${de.isms} zusammenwirkt`,
    businessMissing: `${de.businessProcesses}, mit denen das ${de.isms} zusammenwirkt`,
  },
};

/** How far a process has got, from its records. Undefined where batch 1 loads none. */
function status(id: ProcessId, records: DraftRecords, language: Language): string | undefined {
  const w = wording[language];
  const titles = (kinds: readonly DocumentKind[]) =>
    records.documents.filter((document) => kinds.includes(document.kind)).map((document) => document.title);
  switch (id) {
    case 'risk':
      return records.nextRiskAssessment
        ? w.nextAssessment(date(language, records.nextRiskAssessment))
        : w.notStarted;
    case 'soa':
      return records.soa.length
        ? w.controlsApply(records.soa.filter((entry) => entry.applicable).length, records.soa.length)
        : w.notStarted;
    case 'documents':
      return records.documents.length
        ? w.documentsKept(records.documents.length, records.documents.filter((document) => document.versionInForce !== null).length)
        : w.notStarted;
    case 'audit':
    case 'review': {
      const found = titles(id === 'audit' ? auditKinds : ['management_review']);
      return found.length ? w.documentTitles(found.join(', ')) : w.notStarted;
    }
    default:
      return undefined;
  }
}

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const owners = rows(answers, 'owners');
  // Every owner a row names, once: a process may have more than one.
  const namesOf = (of: readonly Row[]) => [...new Set(of.flatMap((row) => memberName(records, row.owner) ?? []))];

  const blocks = processes.flatMap((process) => {
    const name = process.name[language];
    const owner = namesOf(owners.filter((row) => row.process === process.id)).join(', ');
    const state = status(process.id, records, language);
    return [
      `- ${name}`,
      `  ${w.owner}: ${owner || gap(w.ownerMissing)}`,
      `  ${w.records(process.page)}`,
      ...(state ? [`  ${w.status}: ${state}`] : []),
    ];
  });
  // An owner given without a process is kept, with a gap for the process.
  const unplaced = namesOf(owners.filter((row) => !processes.some((process) => process.id === row.process)));
  const unplacedBlocks = unplaced.flatMap((name) => [`- ${gap(w.processMissing)}`, `  ${w.owner}: ${name}`]);

  const business = lines(answers, 'business');

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [heading(2, w.processes), w.processesText(date(language, today)), ...blocks, ...unplacedBlocks],
    [heading(3, w.business), ...(business.length ? bullets(business) : [gap(w.businessMissing)])],
  ]);
}

export const processOverview: DraftTemplate = {
  kind: 'process_overview',
  needs: ['soa', 'riskAssessments', 'documents'],
  questions: [
    {
      id: 'owners',
      type: 'table',
      label: 'Who owns each process?',
      hint: 'One row per process and owner. A process without an owner becomes a gap.',
      columns: [
        { id: 'process', type: 'choice', label: 'Process', options: processOptions },
        { id: 'owner', type: 'member', label: 'Owner' },
      ],
      prefill: () => processes.map((process) => ({ process: process.id, owner: '' })),
    },
    {
      id: 'business',
      type: 'lines',
      label: 'Business processes the ISMS works with',
      hint: 'One per line, such as sales, hiring and leaving, software development or customer support.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
