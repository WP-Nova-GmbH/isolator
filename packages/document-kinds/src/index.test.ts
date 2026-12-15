import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_KIND_CATEGORIES,
  DOCUMENT_KIND_IDS,
  DOCUMENT_KINDS,
  RENAMED_DOCUMENT_KINDS,
  documentKind,
  documentKindLabel,
  documentKindRefs,
} from './index.ts';

describe('the Document kind catalog', () => {
  it('has exactly 74 kinds', () => {
    expect(DOCUMENT_KINDS).toHaveLength(74);
    expect(DOCUMENT_KIND_IDS).toHaveLength(74);
  });

  it('gives every kind its own stable, machine-readable id', () => {
    expect(new Set(DOCUMENT_KIND_IDS).size).toBe(DOCUMENT_KIND_IDS.length);
    for (const id of DOCUMENT_KIND_IDS) expect(id).toMatch(/^[a-z]+(_[a-z]+)*$/);
  });

  it('gives every kind a label of its own', () => {
    const labels = DOCUMENT_KINDS.map((kind) => kind.label);
    for (const label of labels) expect(label).toMatch(/^[A-Z]\S*( \S+)*$/);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('puts every kind in a known category, and lists them in category order', () => {
    const order = DOCUMENT_KIND_CATEGORIES.map((category) => category.id);
    expect(new Set(order).size).toBe(order.length);
    const seen = DOCUMENT_KINDS.map((kind) => order.indexOf(kind.category));
    expect(seen.every((index) => index >= 0)).toBe(true);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('has the agreed number of kinds in each category', () => {
    const counts = Object.fromEntries(
      DOCUMENT_KIND_CATEGORIES.map(({ id }) => [
        id,
        DOCUMENT_KINDS.filter((kind) => kind.category === id).length,
      ]),
    );
    expect(counts).toEqual({
      context: 5,
      leadership: 2,
      planning: 8,
      support: 5,
      operation: 2,
      performance: 5,
      improvement: 2,
      registers: 4,
      organizational: 12,
      people: 5,
      physical: 4,
      technological: 14,
      general: 6,
    });
  });

  it('writes references the way the standard numbers them', () => {
    for (const kind of DOCUMENT_KINDS) {
      for (const ref of kind.clauseRefs) expect(ref).toMatch(/^(4|5|6|7|8|9|10)(\.\d+){1,2}$/);
      for (const ref of kind.controlRefs) expect(ref).toMatch(/^A\.[5-8]\.\d+$/);
      const refs = documentKindRefs(kind);
      expect(new Set(refs).size).toBe(refs.length);
    }
  });

  it('keeps the clause kinds on their clause', () => {
    for (const kind of DOCUMENT_KINDS) {
      const category = DOCUMENT_KIND_CATEGORIES.find(({ id }) => id === kind.category)!;
      if (category.ref && !category.ref.startsWith('A.')) {
        expect(kind.clauseRefs.length).toBeGreaterThan(0);
        for (const ref of kind.clauseRefs) expect(ref.split('.')[0]).toBe(category.ref);
      }
    }
  });

  it('leaves the general kinds without references', () => {
    for (const kind of DOCUMENT_KINDS.filter(({ category }) => category === 'general')) {
      expect(documentKindRefs(kind)).toEqual([]);
    }
  });

  it('maps the specific policies, not the generic one, to clause 5.2', () => {
    const forClause = DOCUMENT_KINDS.filter((kind) =>
      (kind.clauseRefs as readonly string[]).includes('5.2'),
    );
    expect(forClause.map((kind) => kind.id)).toEqual(['information_security_policy']);
  });
});

describe('renamed kinds', () => {
  it('point at a kind that exists, under an id that no longer does', () => {
    for (const [old, current] of Object.entries(RENAMED_DOCUMENT_KINDS)) {
      expect(DOCUMENT_KIND_IDS).not.toContain(old);
      expect(DOCUMENT_KIND_IDS).toContain(current);
    }
  });

  it('read as the kind they became', () => {
    expect(documentKindLabel('risk_methodology')).toBe('Risk assessment methodology');
    expect(documentKindLabel('internal_audit')).toBe('Internal audit report');
    expect(documentKind('internal_audit')?.id).toBe('internal_audit_report');
  });

  it('leave an id Isolator never had as it is', () => {
    expect(documentKind('made_up')).toBeUndefined();
    expect(documentKindLabel('made_up')).toBe('made_up');
  });
});
