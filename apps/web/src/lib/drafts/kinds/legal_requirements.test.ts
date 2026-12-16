import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { draft } from './fixture';
import { legalRequirements } from './legal_requirements';

const answers: Answers = {
  laws: 'GDPR\nGerman Commercial Code: retention of records',
  contracts: 'Customer contracts: report incidents within 24 hours',
  certifications: 'ISO 27001',
  keeper: 'm2',
  interval: 'yearly',
};

describe('the legal requirements draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every fact and no gaps when everything is known', (language) => {
    const content = draft(legalRequirements, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of ['GDPR', 'retention of records', 'within 24 hours', 'ISO 27001', 'Ben Krause', 'A.5.31']) {
      expect(content).toContain(fact);
    }
  });

  it('writes who keeps it current and how often, in the draft’s language', () => {
    expect(draft(legalRequirements, 'en', answers)).toContain('Ben Krause keeps this list current. It is reviewed once a year');
    expect(draft(legalRequirements, 'de', answers)).toContain('Ben Krause hält diese Liste aktuell. Sie wird jährlich geprüft');
    expect(draft(legalRequirements, 'en', {})).toContain(
      '[[TODO: who]] keeps this list current. It is reviewed [[TODO: how often]].\nSuggestion, keep or delete: it is also reviewed whenever',
    );
  });

  it('names no law the Member didn’t enter, and only suggests data protection law', () => {
    for (const language of ['en', 'de'] as const) {
      const content = draft(legalRequirements, language, {});
      expect(content).not.toMatch(/GDPR|DSGVO|BDSG|NIS ?2|IT-SiG|KRITIS|TTDSG|TDDDG|HGB|AO\b/);
      expect(content).toContain('AWS, Personio');
    }
    expect(draft(legalRequirements, 'en', {})).toContain('Suggestion, keep or delete:');
  });

  it('states whether A.5.31 applies, as the SoA says', () => {
    expect(draft(legalRequirements, 'en', answers, { soa: [{ ref: 'A.5.31', applicable: false, status: 'not_started', ownerId: null }] })).toContain(
      'marks control A.5.31 as not applicable',
    );
    expect(draft(legalRequirements, 'en', answers, { soa: [] })).toContain(
      '[[TODO: whether control A.5.31 applies in the Statement of Applicability]]',
    );
  });
});
