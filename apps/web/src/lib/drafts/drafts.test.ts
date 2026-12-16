import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import { readinessGroups, type ReadinessData } from '@/lib/readiness';
import type { RiskCriteria } from '@/lib/risks';
import { DRAFT_KINDS, draftTemplate, writeDraft } from './index';
import { emptyRecords } from './records';
import { LANGUAGES, type DraftTemplate } from './types';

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
  (entry): entry is DraftTemplate => entry !== undefined && entry !== 'pending',
);

const today = '2026-12-16';
const HEADING = /^\d+\. \S/;

describe('the registry', () => {
  it('has exactly the kinds the Readiness checklist asks a Document for', () => {
    expect(checklistKinds).toHaveLength(23);
    expect(Object.keys(DRAFT_KINDS).sort()).toEqual([...new Set(checklistKinds)].sort());
  });

  it('files each template under its own kind', () => {
    for (const [kind, entry] of Object.entries(DRAFT_KINDS)) {
      if (entry !== 'pending') expect(entry?.kind).toBe(kind);
    }
  });

  it('offers no draft for a pending kind or a kind outside the checklist', () => {
    const pending = Object.entries(DRAFT_KINDS).find(([, entry]) => entry === 'pending');
    if (pending) expect(draftTemplate(pending[0])).toBeUndefined();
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

        it('drafts from no records and no answers, with a gap for every missing fact', () => {
          const { title, content } = writeDraft(template, language, input);
          expect(title.trim()).not.toBe('');
          expect(countGaps(content)).toBeGreaterThan(0);
        });

        it('gives the same text for the same input', () => {
          expect(writeDraft(template, language, input)).toEqual(
            writeDraft(template, language, input),
          );
        });

        it('never shows a missing value as code, and has no empty heading', () => {
          const { content } = writeDraft(template, language, input);
          expect(content).not.toMatch(/undefined|null|NaN|\[object Object\]/);
          const lines = content.split('\n');
          lines.forEach((line, index) => {
            if (!HEADING.test(line)) return;
            const next = lines[index + 1] ?? '';
            expect(next.trim(), `"${line}" has nothing under it`).not.toBe('');
            expect(HEADING.test(next), `"${line}" has nothing under it`).toBe(false);
          });
        });
      });
    }
  });
}
