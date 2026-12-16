import { lines, text } from '../answers';
import { bullets, compose, date, heading, suggestion } from '../format';
import { gap } from '../gaps';
import { documentOf } from '../records';
import { de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// Awareness (7.3): how people learn the policy, and the awareness sessions. Dates are written as
// the Member gave them; the draft never checks them against the calendar.

const wording = {
  en: {
    title: 'Awareness records',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document records how the people who work for ${organization} learn about information security: the information security policy, how their own work keeps information safe, and what follows when the rules aren’t kept.`,
    organizationMissing: 'the organization’s name',
    policy: 'The policy',
    policyText: (title: string, version: number, confirmedOn: string | null) =>
      `The information security policy in force is “${title}”, version ${version}${confirmedOn ? `, confirmed on ${confirmedOn}` : ''}.`,
    policyMissing: 'the information security policy in force: it has no confirmed version yet',
    learning: 'Staff learn the policy as follows:',
    learningMissing: 'how staff learn the policy',
    sessions: 'Awareness sessions',
    last: 'Last session',
    next: 'Next session',
    dateMissing: 'the date',
    attendance: 'Attendance is recorded',
    attendanceMissing: 'how attendance is recorded',
    topics: 'Topics:',
    topicsMissing: 'the topics',
    who: 'Who takes part',
    whoText: (organization: string) =>
      suggestion('en', `everyone who works for ${organization} takes part, not only the people in Isolator.`),
    members: (asOf: string, names: string) => `In Isolator, as of ${asOf}: ${names}.`,
  },
  de: {
    title: de.awarenessRecords,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument hält fest, wie die Personen, die für ${organization} arbeiten, über Informationssicherheit lernen: die ${de.policy}, wie ihre eigene Arbeit Informationen schützt und was folgt, wenn Regeln nicht eingehalten werden.`,
    organizationMissing: `Name der ${de.organization}`,
    policy: `Die ${de.policyShort}`,
    policyText: (title: string, version: number, confirmedOn: string | null) =>
      `In Kraft ist die ${de.policy} „${title}“, Version ${version}${confirmedOn ? `, bestätigt am ${confirmedOn}` : ''}.`,
    policyMissing: `die geltende ${de.policy}: sie hat noch keine bestätigte Version`,
    learning: `So lernen alle, die für die ${de.organization} arbeiten, die ${de.policyShort} kennen:`,
    learningMissing: `wie die ${de.policyShort} bekannt gemacht wird`,
    sessions: de.awareness,
    // Not `training`: that is the competence draft's word for courses.
    last: `Letzte ${de.awareness}`,
    next: `Nächste ${de.awareness}`,
    dateMissing: 'das Datum',
    attendance: 'Die Teilnahme wird so festgehalten',
    attendanceMissing: 'wie die Teilnahme festgehalten wird',
    topics: 'Themen:',
    topicsMissing: 'die Themen',
    who: 'Wer teilnimmt',
    whoText: (organization: string) =>
      suggestion('de', `Alle, die für ${organization} arbeiten, nehmen teil, nicht nur die Personen in Isolator.`),
    members: (asOf: string, names: string) => `In Isolator, Stand ${asOf}: ${names}.`,
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const policy = documentOf(records, 'information_security_policy');
  const day = (id: string) => {
    const value = text(answers, id);
    return value ? date(language, value) : gap(w.dateMissing);
  };
  const topics = lines(answers, 'topics');

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [
      heading(2, w.policy),
      policy && policy.versionInForce !== null
        ? w.policyText(policy.title, policy.versionInForce, policy.confirmedOn && date(language, policy.confirmedOn))
        : gap(w.policyMissing),
      '',
      w.learning,
      text(answers, 'learning') ?? gap(w.learningMissing),
    ],
    [
      heading(3, w.sessions),
      `${w.last}: ${day('lastSession')}`,
      `${w.next}: ${day('nextSession')}`,
      `${w.attendance}: ${text(answers, 'attendance') ?? gap(w.attendanceMissing)}`,
      '',
      w.topics,
      ...(topics.length ? bullets(topics) : [gap(w.topicsMissing)]),
    ],
    [
      heading(4, w.who),
      w.whoText(organization),
      ...(records.members.length
        ? [w.members(date(language, today), records.members.map((member) => member.name).join(', '))]
        : []),
    ],
  ]);
}

export const awareness: DraftTemplate = {
  kind: 'awareness',
  needs: ['documents'],
  questions: [
    {
      id: 'learning',
      type: 'longText',
      label: 'How do staff learn the policy?',
      hint: 'Such as “New staff read and sign it in their first week; everyone gets it again after each change”.',
    },
    { id: 'lastSession', type: 'date', label: 'Last awareness session' },
    { id: 'nextSession', type: 'date', label: 'Next awareness session' },
    {
      id: 'attendance',
      type: 'text',
      label: 'How is attendance recorded?',
      hint: 'Such as “Sign-in list, kept with HR”.',
    },
    {
      id: 'topics',
      type: 'lines',
      label: 'Topics',
      hint: 'One per line, such as phishing, passwords, reporting incidents.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
