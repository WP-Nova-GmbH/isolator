import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import { writeDraft } from '../index';
import type { Answers, DraftRecords, Question } from '../types';
import { emptyRecords } from './fixture';
import { scope } from './scope';

const records: DraftRecords = {
  ...emptyRecords('Acme GmbH'),
  assets: [
    { name: 'Customer database', type: 'information', location: 'Berlin office', ownerId: null, technicalOwnerId: null },
    { name: 'Web shop', type: 'software', location: 'AWS eu-central-1', ownerId: null, technicalOwnerId: null },
    { name: 'Laptops', type: 'hardware', location: 'Berlin office', ownerId: null, technicalOwnerId: null },
    { name: 'Payroll export', type: 'information', location: '', ownerId: null, technicalOwnerId: null },
  ],
  suppliers: [
    { name: 'AWS', provides: 'Cloud hosting', criticality: 'high', handlesPersonalData: true, ownerId: null, nextReviewOn: '2027-06-01' },
    { name: 'Lexware', provides: '', criticality: null, handlesPersonalData: null, ownerId: null, nextReviewOn: '2027-06-01' },
  ],
};

const answers: Answers = {
  legalEntities: ['Acme GmbH', 'Acme Services GmbH'],
  sites: 'Berlin office\nAWS eu-central-1',
  units: 'Software development\nCustomer support',
  hasExclusions: true,
  exclusions: [{ exclusion: 'Payroll', reason: 'Run by our tax adviser outside our premises' }],
};

const today = '2026-12-16';
const draft = (language: 'en' | 'de', input: Partial<{ records: DraftRecords; answers: Answers }>) =>
  writeDraft(scope, language, { records, answers, today, ...input }).content;

function prefill(id: string) {
  const question = scope.questions.find((entry) => entry.id === id) as Question;
  return question.prefill?.({ records, today });
}

describe('the scope draft', () => {
  it('prefills the legal entity with the Organization and the sites with asset locations', () => {
    expect(prefill('legalEntities')).toEqual(['Acme GmbH']);
    expect(prefill('sites')).toEqual(['AWS eu-central-1', 'Berlin office']);
  });

  it.each(['en', 'de'] as const)('in %s, has no gaps when everything is known', (language) => {
    const content = draft(language, {});
    expect(countGaps(content)).toBe(0);
    for (const fact of [
      'Acme GmbH',
      'Acme Services GmbH',
      'Berlin office',
      'AWS eu-central-1',
      'Software development',
      'AWS: Cloud hosting',
      '- Lexware',
      'Payroll',
      'Run by our tax adviser outside our premises',
    ]) {
      expect(content).toContain(fact);
    }
  });

  it('counts assets by type and dates the count', () => {
    expect(draft('en', {})).toContain('as of 2026-12-16:\n- Information: 2\n- Software: 1\n- Hardware: 1');
    expect(draft('de', {})).toContain('Stand 16.12.2026:\n- Informationen: 2\n- Software: 1\n- Hardware: 1');
  });

  it('says nothing is excluded only when the Member said so', () => {
    expect(draft('en', { answers: { ...answers, hasExclusions: false, exclusions: [] } })).toContain(
      'Nothing within the legal entities and sites above is left out of the ISMS.',
    );
    expect(draft('de', { answers: { ...answers, hasExclusions: false, exclusions: [] } })).toContain(
      'Nichts von dem, was oben unter „Rechtliche Einheiten“ und „Standorte“ steht, ist vom ISMS ausgenommen.',
    );
    const unanswered = draft('en', { answers: { ...answers, hasExclusions: undefined, exclusions: [] } });
    expect(unanswered).toContain('[[TODO: whether anything is left out of the ISMS, and why]]');
    const yesButNone = draft('de', { answers: { ...answers, hasExclusions: true, exclusions: [] } });
    expect(yesButNone).toContain('[[TODO: was vom ISMS ausgenommen ist, und warum]]');
  });

  it('keeps exclusions listed after a no, below a gap asking which is right', () => {
    const content = draft('en', { answers: { ...answers, hasExclusions: false } });
    expect(content).toContain(
      '7. Exclusions\n[[TODO: whether these exclusions apply, as the answer was that nothing is left out]]\n- Exclusion: Payroll',
    );
  });

  it('marks an exclusion without a reason', () => {
    const content = draft('de', {
      answers: { ...answers, exclusions: [{ exclusion: 'Lohnabrechnung', reason: '' }] },
    });
    expect(content).toContain('- Ausschluss: Lohnabrechnung\n  Begründung: [[TODO: warum es ausgenommen ist]]');
  });

  it('marks every missing fact with no records and no answers', () => {
    const content = draft('en', { records: emptyRecords(), answers: {} });
    expect(countGaps(content)).toBe(7);
    expect(content).toContain('[[TODO: the organization’s name]]');
  });
});
