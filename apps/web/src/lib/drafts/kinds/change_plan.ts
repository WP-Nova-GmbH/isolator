import { memberName, rows, text, yesNo } from '../answers';
import { blocks, compose, date, heading, yesNoAndDetails } from '../format';
import { gap } from '../gaps';
import { de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// How changes to the ISMS are planned (6.3), and the changes planned now. No records: what
// changes, and why, only the Member knows. "None planned now" is an answer, not a gap.

const wording = {
  en: {
    title: 'ISMS change plan',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document describes how ${organization} plans changes to its information security management system (ISMS), so that they are made deliberately, and lists the changes planned now.`,
    organizationMissing: 'the organization’s name',
    identifying: 'Identifying and approving changes',
    identifyingMissing: 'how changes to the ISMS are identified and approved',
    planning: 'Planning a change',
    planningMissing: 'how each change is planned',
    planned: 'Changes planned now',
    noChanges: (asOf: string) => `As of ${asOf}, no changes to the ISMS are planned.`,
    changesMissing: 'the changes planned now, or that there are none',
    whichChanges: 'the changes planned now',
    changesContradicted: 'whether these changes are planned, as the answer was that none are',
    changeLabel: 'Change',
    changeMissing: 'the change',
    reasonLabel: 'Reason',
    reasonMissing: 'why',
    ownerLabel: 'Owner',
    ownerMissing: 'who is responsible',
    dueLabel: 'Due',
    dueMissing: 'by when',
  },
  de: {
    title: de.changePlan,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument beschreibt, wie ${organization} Änderungen am ${de.ismsLong} (${de.isms}) plant, damit sie bewusst vorgenommen werden, und nennt die derzeit geplanten Änderungen.`,
    organizationMissing: `Name der ${de.organization}`,
    identifying: 'Änderungen erkennen und freigeben',
    identifyingMissing: `wie Änderungen am ${de.isms} erkannt und freigegeben werden`,
    planning: 'Eine Änderung planen',
    planningMissing: 'wie jede Änderung geplant wird',
    planned: 'Derzeit geplante Änderungen',
    noChanges: (asOf: string) => `Stand ${asOf} sind keine Änderungen am ${de.isms} geplant.`,
    changesMissing: 'die derzeit geplanten Änderungen, oder dass keine geplant sind',
    whichChanges: 'die derzeit geplanten Änderungen',
    changesContradicted: 'ob diese Änderungen geplant sind, da die Antwort war, dass keine geplant sind',
    changeLabel: 'Änderung',
    changeMissing: 'die Änderung',
    reasonLabel: de.reason,
    reasonMissing: 'warum',
    ownerLabel: de.owner,
    ownerMissing: 'wer verantwortlich ist',
    dueLabel: 'Fällig',
    dueMissing: 'bis wann',
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const planned = yesNoAndDetails(
    yesNo(answers, 'hasChanges'),
    blocks(rows(answers, 'changes'), [
      { id: 'change', label: w.changeLabel, missing: w.changeMissing },
      { id: 'reason', label: w.reasonLabel, missing: w.reasonMissing },
      { id: 'owner', label: w.ownerLabel, missing: w.ownerMissing, show: (id) => memberName(records, id) },
      { id: 'due', label: w.dueLabel, missing: w.dueMissing, show: (iso) => date(language, iso) },
    ]),
    {
      no: w.noChanges(date(language, today)),
      missing: w.changesMissing,
      yesMissing: w.whichChanges,
      contradicted: w.changesContradicted,
    },
  );

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [heading(2, w.identifying), text(answers, 'identifying') ?? gap(w.identifyingMissing)],
    [heading(3, w.planning), text(answers, 'planning') ?? gap(w.planningMissing)],
    [heading(4, w.planned), ...planned],
  ]);
}

export const changePlan: DraftTemplate = {
  kind: 'change_plan',
  needs: [],
  questions: [
    {
      id: 'identifying',
      type: 'longText',
      label: 'How are changes to the ISMS identified and approved?',
      hint: 'Such as “Proposed in the monthly ISMS meeting, approved by the information security officer, and by the management when they need budget”.',
    },
    {
      id: 'planning',
      type: 'longText',
      label: 'How is each change planned?',
      hint: 'What is thought through first, such as its purpose and consequences, who is affected, what it needs, and who is responsible.',
    },
    { id: 'hasChanges', type: 'yesNo', label: 'Are changes to the ISMS planned now?' },
    {
      id: 'changes',
      type: 'table',
      label: 'Changes planned now',
      columns: [
        { id: 'change', type: 'text', label: 'Change' },
        { id: 'reason', type: 'text', label: 'Reason' },
        { id: 'owner', type: 'member', label: 'Owner' },
        { id: 'due', type: 'date', label: 'Due' },
      ],
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
