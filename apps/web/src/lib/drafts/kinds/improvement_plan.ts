import { memberName, rows, text } from '../answers';
import { nonconformityLines } from '../figures';
import { blocks, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// Continual improvement (10.1): the corrective actions on open Nonconformities, from Isolator, and
// the Organization's own improvement initiatives, kept apart. An open Nonconformity without a
// corrective action gets a gap that says to add one in Isolator.

const wording = {
  en: {
    title: 'Improvement plan',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This plan sets out how ${organization} improves its information security management system (ISMS): the corrective actions on Nonconformities, and its own improvement initiatives.`,
    organizationMissing: 'the organization’s name',
    corrective: 'Corrective actions',
    correctiveText: (asOf: string) =>
      `Corrective actions are Tasks on the Nonconformity in Isolator, each with an owner and a due date once agreed. Open Nonconformities, as of ${asOf}:`,
    correctiveMissing: (ref: string) => `a corrective action, as a Task on ${ref} in Isolator`,
    noneOpen: (asOf: string) => `No Nonconformity is open in Isolator, as of ${asOf}.`,
    initiatives: 'Improvement initiatives',
    whatLabel: 'What',
    whatMissing: 'what',
    ownerLabel: 'Owner',
    ownerMissing: 'who',
    dueLabel: 'Due',
    dueMissing: 'by when',
    initiativesMissing: 'the improvement initiatives, each with its owner and due date, or that there are none',
    tracking: 'Follow-up',
    trackingMissing: 'how improvement is followed up',
  },
  de: {
    title: de.improvementPlan,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieser Plan legt fest, wie ${organization} das ${de.ismsLong} (${de.isms}) verbessert: durch ${de.correctiveActions} zu ${de.nonconformities} und durch eigene Vorhaben.`,
    organizationMissing: `Name der ${de.organization}`,
    corrective: de.correctiveActions,
    correctiveText: (asOf: string) =>
      `${de.correctiveActions} sind ${de.tasks} an der ${de.nonconformity} in Isolator, jeweils mit verantwortlicher Person und Fälligkeit, sobald sie vereinbart sind. Offene ${de.nonconformities}, Stand ${asOf}:`,
    correctiveMissing: (ref: string) => `eine ${de.correctiveAction}, als ${de.task} an ${ref} in Isolator`,
    noneOpen: (asOf: string) => `In Isolator ist keine ${de.nonconformity} offen, Stand ${asOf}.`,
    initiatives: `Vorhaben für ${de.improvements}`,
    whatLabel: 'Was',
    whatMissing: 'was',
    ownerLabel: de.owner,
    ownerMissing: 'wer',
    dueLabel: 'Fällig',
    dueMissing: 'bis wann',
    initiativesMissing: 'die Vorhaben, jeweils mit verantwortlicher Person und Fälligkeit, oder dass es keine gibt',
    tracking: 'Nachverfolgung',
    trackingMissing: 'wie die Verbesserung nachverfolgt wird',
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const asOf = date(language, today);
  const organization = records.organizationName || gap(w.organizationMissing);
  const open = records.nonconformities.filter((nonconformity) => nonconformity.open);
  const initiatives = rows(answers, 'initiatives');

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.corrective),
      ...(open.length
        ? [
            w.correctiveText(asOf),
            ...open.flatMap((nonconformity) => {
              const nonconformityAndTasks = nonconformityLines(language, records, nonconformity, today);
              return nonconformityAndTasks.length > 1
                ? nonconformityAndTasks
                : [...nonconformityAndTasks, `  - ${gap(w.correctiveMissing(nonconformity.ref))}`];
            }),
          ]
        : [w.noneOpen(asOf)]),
    ],
    [
      heading(3, w.initiatives),
      ...(initiatives.length
        ? blocks(initiatives, [
            { id: 'what', label: w.whatLabel, missing: w.whatMissing },
            { id: 'owner', label: w.ownerLabel, missing: w.ownerMissing, show: (id) => memberName(records, id) },
            { id: 'due', label: w.dueLabel, missing: w.dueMissing, show: (iso) => date(language, iso) },
          ])
        : [gap(w.initiativesMissing)]),
    ],
    [heading(4, w.tracking), text(answers, 'tracking') ?? gap(w.trackingMissing)],
  ]);
}

export const improvementPlan: DraftTemplate = {
  kind: 'improvement_plan',
  needs: ['nonconformities', 'tasks'],
  questions: [
    {
      id: 'initiatives',
      type: 'table',
      label: 'Improvement initiatives',
      hint: 'Improvements of your own, apart from the corrective actions on Nonconformities, which come from Isolator.',
      columns: [
        { id: 'what', type: 'text', label: 'What' },
        { id: 'owner', type: 'member', label: 'Owner' },
        { id: 'due', type: 'date', label: 'Due' },
      ],
    },
    {
      id: 'tracking',
      type: 'longText',
      label: 'How improvement is followed up',
      hint: 'Such as “Each initiative is a Task in Isolator, and the management review looks at where they stand.”',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
