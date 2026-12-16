import { roleLabels } from '@/lib/members';
import { lines, rows } from '../answers';
import { blocks, bullets, compose, date, heading } from '../format';
import { gap } from '../gaps';
import { ROLE_RIGHTS } from '../options';
import { membersByRole } from '../records';
import { de } from '../terms';
import type { DraftInput, DraftTemplate, Language } from '../types';

// Control of documented information (7.5.3). How Isolator keeps Documents is stated as the code
// does it; document_control.test.ts names where each statement comes from. The text never writes
// the gap marker itself, or no version of this Document could be confirmed.

const wording = {
  en: {
    title: 'Document control',
    purpose: 'Purpose',
    purposeText: (organization: string) =>
      `This document describes how ${organization} creates, changes, approves, keeps and protects the documents and records of its information security management system (ISMS).`,
    organizationMissing: 'the organization’s name',
    isolator: 'Documents in Isolator',
    rules: [
      'Every Document is kept in Isolator, with a title, a kind, an owner and its versions.',
      'A new version starts as a draft, which can be changed until it is confirmed.',
      'Each version is confirmed in Isolator, which records who confirmed it and when. A version with an unfilled gap can’t be confirmed.',
      'The content and date of a confirmed version can’t be changed. A change needs a new version, which is confirmed in turn. The last confirmed version stays in force until a newer one is confirmed.',
      'A Document that no longer applies is withdrawn, with a reason. It stays on record with all its versions, and can be reinstated. Only a Document that was never confirmed can be deleted.',
      'Every change is recorded in the Audit trail: who, when, what changed, and why where a reason is asked for. Entries can only be added to the Audit trail, never changed or deleted.',
    ],
    access: 'Access',
    accessText: (organization: string, asOf: string) =>
      `Only Members of ${organization} in Isolator can see its Documents. What each Role may do, as of ${asOf}:`,
    rightsLabel: 'Rights',
    accessMissing: 'who has access to the Documents in Isolator',
    external: 'Documents of outside origin',
    documentLabel: 'Document',
    documentMissing: 'the document',
    keptLabel: 'Kept in',
    keptMissing: 'where it is kept',
    externalMissing: 'documents of outside origin, such as contracts or manuals, and where they are kept, or that there are none',
    retention: 'Retention',
    recordLabel: 'Record',
    recordMissing: 'the record',
    periodLabel: 'Kept for',
    periodMissing: 'how long',
    retentionMissing: 'how long each kind of record is kept',
    outside: 'Documents kept outside Isolator',
    outsideMissing: 'documents kept outside Isolator, or that there are none',
  },
  de: {
    title: de.documentControl,
    purpose: 'Zweck',
    purposeText: (organization: string) =>
      `Dieses Dokument beschreibt, wie ${organization} die Dokumente und Aufzeichnungen im ${de.ismsLong} (${de.isms}) erstellt, ändert, freigibt, aufbewahrt und schützt.`,
    organizationMissing: `Name der ${de.organization}`,
    isolator: 'Dokumente in Isolator',
    rules: [
      'Jedes Dokument wird in Isolator geführt, mit Titel, Art, verantwortlicher Person und seinen Versionen.',
      'Eine neue Version beginnt als Entwurf, der sich ändern lässt, bis er bestätigt ist.',
      'Jede Version wird in Isolator bestätigt. Isolator hält fest, wer bestätigt hat und wann. Eine Version mit einer offenen Lücke lässt sich nicht bestätigen.',
      'Inhalt und Datum einer bestätigten Version lassen sich nicht ändern. Eine Änderung braucht eine neue Version, die wiederum bestätigt wird. Die zuletzt bestätigte Version bleibt in Kraft, bis eine neuere bestätigt ist.',
      'Ein Dokument, das nicht mehr gilt, wird mit Begründung zurückgezogen. Es bleibt mit allen Versionen erhalten und kann wieder in Kraft gesetzt werden. Nur ein Dokument, das nie bestätigt wurde, lässt sich löschen.',
      `Jede Änderung steht im ${de.auditTrail}: wer, wann, was sich geändert hat und, wo eine Begründung verlangt wird, warum. Einträge lassen sich nur hinzufügen, nie ändern oder löschen.`,
    ],
    access: 'Zugriff',
    accessText: (organization: string, asOf: string) =>
      `Die Dokumente von ${organization} in Isolator sehen nur deren ${de.members}. Was jede ${de.role} darf, Stand ${asOf}:`,
    rightsLabel: 'Rechte',
    accessMissing: 'wer in Isolator Zugriff auf die Dokumente hat',
    external: 'Dokumente externer Herkunft',
    documentLabel: 'Dokument',
    documentMissing: 'das Dokument',
    keptLabel: 'Aufbewahrungsort',
    keptMissing: 'wo es aufbewahrt wird',
    externalMissing: 'Dokumente externer Herkunft, etwa Verträge oder Handbücher, und wo sie aufbewahrt werden, oder dass es keine gibt',
    retention: 'Aufbewahrung',
    recordLabel: 'Aufzeichnung',
    recordMissing: 'die Aufzeichnung',
    periodLabel: 'Aufbewahrungsfrist',
    periodMissing: 'wie lange',
    retentionMissing: 'wie lange jede Art von Aufzeichnung aufbewahrt wird',
    outside: 'Dokumente außerhalb von Isolator',
    outsideMissing: 'Dokumente, die außerhalb von Isolator geführt werden, oder dass es keine gibt',
  },
};

function write(language: Language, { records, answers, today }: DraftInput): string {
  const w = wording[language];
  const organization = records.organizationName || gap(w.organizationMissing);
  const byRole = membersByRole(records);
  const external = rows(answers, 'external');
  const retention = rows(answers, 'retention');
  const outside = lines(answers, 'outside');

  return compose([
    [heading(1, w.purpose), w.purposeText(organization)],
    [heading(2, w.isolator), ...bullets(w.rules)],
    [
      heading(3, w.access),
      ...(byRole.length
        ? [
            w.accessText(organization, date(language, today)),
            ...byRole.flatMap(({ role, members }) => [
              `- ${roleLabels[role]}: ${members.map((member) => member.name).join(', ')}`,
              `  ${w.rightsLabel}: ${ROLE_RIGHTS[role][language]}`,
            ]),
          ]
        : [gap(w.accessMissing)]),
    ],
    [
      heading(4, w.external),
      ...(external.length
        ? blocks(external, [
            { id: 'document', label: w.documentLabel, missing: w.documentMissing },
            { id: 'kept', label: w.keptLabel, missing: w.keptMissing },
          ])
        : [gap(w.externalMissing)]),
    ],
    [
      heading(5, w.retention),
      ...(retention.length
        ? blocks(retention, [
            { id: 'record', label: w.recordLabel, missing: w.recordMissing },
            { id: 'period', label: w.periodLabel, missing: w.periodMissing },
          ])
        : [gap(w.retentionMissing)]),
    ],
    [heading(6, w.outside), ...(outside.length ? bullets(outside) : [gap(w.outsideMissing)])],
  ]);
}

export const documentControl: DraftTemplate = {
  kind: 'document_control',
  needs: [],
  questions: [
    {
      id: 'external',
      type: 'table',
      label: 'Documents of outside origin',
      hint: 'Documents from outside that the ISMS relies on, such as contracts, certificates or manuals, and where each is kept.',
      columns: [
        { id: 'document', type: 'text', label: 'Document' },
        { id: 'kept', type: 'text', label: 'Kept where' },
      ],
    },
    {
      id: 'retention',
      type: 'table',
      label: 'Retention periods',
      hint: 'How long each kind of record is kept, such as “Audit reports: 3 years”.',
      columns: [
        { id: 'record', type: 'text', label: 'Record' },
        { id: 'period', type: 'text', label: 'Period' },
      ],
    },
    {
      id: 'outside',
      type: 'lines',
      label: 'Documents kept outside Isolator',
      hint: 'One per line, with where they are, such as “Signed contracts: the file server, folder Legal”. Write “None” if there are none.',
    },
  ],
  title: { en: wording.en.title, de: wording.de.title },
  draft: {
    en: (input) => write('en', input),
    de: (input) => write('de', input),
  },
};
