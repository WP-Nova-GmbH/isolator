import { countGaps } from '@isolator/document-kinds';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readinessGroups, type ReadinessData } from '@/lib/readiness';
import type { RiskCriteria } from '@/lib/risks';
import { prefilledAnswers } from './answers';
import { DRAFT_KINDS, draftTemplate, writeDraft } from './index';
import { emptyRecords, records, today } from './kinds/fixture';
import {
  LANGUAGES,
  type Answers,
  type Column,
  type DraftInput,
  type DraftRecords,
  type DraftTemplate,
  type RecordSource,
  type Row,
} from './types';

// The rules every template follows. Each kind's own test checks what it draws from records and
// answers; this one checks that no template can break the rules, whatever it is given.

const noRecords: ReadinessData = {
  risks: [],
  assessments: [],
  criteria: { saved: false } as RiskCriteria,
  soa: [],
  documents: [],
  nonconformities: [],
  tasks: [],
};

const checklistKinds = readinessGroups(noRecords)
  .flatMap((group) => group.items)
  .flatMap((item) => (item.kind ? [item.kind] : []));

const templates = Object.values(DRAFT_KINDS).filter(
  (entry): entry is DraftTemplate => entry !== undefined,
);

const HEADING = /^\d+\. \S/;

/** An answer of the right type for a question or a cell: a date, a Member, a choice, or text. */
function answerFor(type: string, id: string, options?: readonly { value: string }[]): string {
  if (type === 'date') return '2026-11-01';
  if (type === 'member') return records.members[0].id;
  if (type === 'choice') return options?.[0]?.value ?? '';
  return `Answer to ${id}`;
}

const cell = (column: Column) => answerFor(column.type, column.id, column.type === 'choice' ? column.options : undefined);

/** Every question answered, on top of what the records prefill: rows keep their suggestions. */
function everythingAnswered(template: DraftTemplate, yes: boolean): Answers {
  const answers: Record<string, Answers[string]> = { ...prefilledAnswers(template.questions, { records, today }) };
  for (const question of template.questions) {
    const given = answers[question.id];
    if (question.type === 'yesNo') answers[question.id] = yes;
    else if (question.type === 'table') {
      const rows = Array.isArray(given) && given.length ? (given as Row[]) : [{}];
      answers[question.id] = rows.map((row) => ({
        ...row,
        ...Object.fromEntries(question.columns.map((column) => [column.id, row[column.id] || cell(column)])),
      }));
    } else if (question.type === 'lines') answers[question.id] = given || `First ${question.id}\nSecond ${question.id}`;
    else answers[question.id] = given || answerFor(question.type, question.id, question.type === 'choice' ? question.options : undefined);
  }
  return answers;
}

/** What each source puts in the records; the Organization's name and its Members always come. */
const LOADS: Record<RecordSource, readonly (keyof DraftRecords)[]> = {
  assets: ['assets', 'scans'],
  suppliers: ['suppliers'],
  soa: ['soa'],
  risks: ['risks', 'riskCriteria'],
  riskAssessments: ['riskAssessments', 'nextRiskAssessment'],
  nonconformities: ['nonconformities'],
  incidents: ['incidents'],
  documents: ['documents'],
  tasks: ['tasks'],
  evidence: ['evidence'],
  supplierReviews: ['supplierReviews', 'suppliers'],
};

/** The fixture as the loader gives it to a template: only what its needs load, the rest empty. */
function onlyNeeded(template: DraftTemplate): DraftRecords {
  const loaded = template.needs.flatMap((source) => LOADS[source]);
  return {
    ...emptyRecords(records.organizationName),
    members: records.members,
    ...Object.fromEntries(loaded.map((key) => [key, records[key]])),
  };
}

const inputs = (template: DraftTemplate): [string, DraftInput][] => [
  ['no records and no answers', { records: emptyRecords(), answers: {}, today }],
  ['the records and their suggestions', { records, answers: prefilledAnswers(template.questions, { records, today }), today }],
  ['every question answered, yes to each yes-or-no', { records, answers: everythingAnswered(template, true), today }],
  ['every question answered, no to each yes-or-no', { records, answers: everythingAnswered(template, false), today }],
];

afterEach(() => {
  vi.useRealTimers();
});

describe('the registry', () => {
  it('has exactly the kinds the Readiness checklist asks a Document for', () => {
    expect(checklistKinds).toHaveLength(23);
    expect(Object.keys(DRAFT_KINDS).sort()).toEqual([...new Set(checklistKinds)].sort());
  });

  it('files each template under its own kind', () => {
    for (const [kind, entry] of Object.entries(DRAFT_KINDS)) {
      expect(entry?.kind).toBe(kind);
    }
  });

  it('offers a draft for every checklist kind, and none for a kind outside the checklist', () => {
    for (const kind of checklistKinds) expect(draftTemplate(kind)?.kind).toBe(kind);
    expect(draftTemplate('backup_policy')).toBeUndefined();
    expect(draftTemplate(null)).toBeUndefined();
  });
});

for (const template of templates) {
  describe(`the ${template.kind} template`, () => {
    it('has unique question ids, and unique column ids in each table', () => {
      const ids = template.questions.map((question) => question.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const question of template.questions) {
        if (question.type !== 'table') continue;
        const columns = question.columns.map((column) => column.id);
        expect(new Set(columns).size).toBe(columns.length);
      }
    });

    for (const { id: language } of LANGUAGES) {
      describe(`in ${language}`, () => {
        const input = { records: emptyRecords(), answers: {}, today };

        // A record a template reads but doesn't list is never loaded, so the draft would count none.
        it('reads only the records its needs load', () => {
          const from = (given: DraftRecords) =>
            writeDraft(template, language, {
              records: given,
              answers: prefilledAnswers(template.questions, { records: given, today }),
              today,
            });
          expect(from(onlyNeeded(template))).toEqual(from(records));
        });

        it('drafts from no records and no answers, with a gap for every missing fact', () => {
          const { title, content } = writeDraft(template, language, input);
          expect(title.trim()).not.toBe('');
          expect(countGaps(content)).toBeGreaterThan(0);
        });

        for (const [name, given] of inputs(template)) {
          it(`gives the same text for the same input on another day, from ${name}`, () => {
            const first = writeDraft(template, language, given);
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2031-07-04T23:59:00Z'));
            expect(writeDraft(template, language, given)).toEqual(first);
          });

          it(`never shows a missing value as code, and has no empty heading, from ${name}`, () => {
            const { content } = writeDraft(template, language, given);
            expect(content).not.toMatch(/undefined|null|NaN|\[object Object\]/);
            const lines = content.split('\n');
            lines.forEach((line, index) => {
              if (!HEADING.test(line)) return;
              const next = lines[index + 1] ?? '';
              expect(next.trim(), `"${line}" has nothing under it`).not.toBe('');
              expect(HEADING.test(next), `"${line}" has nothing under it`).toBe(false);
            });
          });
        }
      });
    }
  });
}
