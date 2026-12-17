import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers, DraftDocument } from '../types';
import { doc, draft, records } from './fixture';
import { informationSecurityPolicy } from './information_security_policy';

const answers: Answers = {
  signer: 'm1',
  staff: 'On the intranet, and in every new starter’s first week.',
  recipients: 'Customers, on request\nOur IT service provider',
  interval: 'yearly',
};

const documents: DraftDocument[] = [
  ...records.documents,
  doc('Security objectives 2027', 'objectives', false),
];

describe('the information security policy draft', () => {
  it.each(['en', 'de'] as const)('in %s, names the Organization, its scope and objectives, with no gaps', (language) => {
    const content = draft(informationSecurityPolicy, language, answers, { documents });
    expect(countGaps(content)).toBe(0);
    for (const fact of [
      'Acme GmbH',
      'Scope of the ISMS',
      'Security objectives 2027',
      'Anna Weber',
      'new starter’s first week',
      '- Customers, on request',
    ]) {
      expect(content).toContain(fact);
    }
  });

  it('makes the three commitments, in its own short words', () => {
    const content = draft(informationSecurityPolicy, 'en', answers, { documents });
    expect(content).toContain('The management of Acme GmbH commits to:\n- comply with the laws');
    expect(content).toContain('- keep improving the ISMS');
    expect(content).toContain('- set information security objectives');
    expect(draft(informationSecurityPolicy, 'de', answers, { documents })).toContain(
      'Die Geschäftsleitung von Acme GmbH verpflichtet sich,\n- die Gesetze',
    );
  });

  it('writes how often it is reviewed in the draft’s language', () => {
    expect(draft(informationSecurityPolicy, 'en', answers, { documents })).toContain('This policy is reviewed once a year');
    expect(draft(informationSecurityPolicy, 'de', answers, { documents })).toContain('Diese Leitlinie wird jährlich überprüft');
  });

  it('lists who outside receives the policy so that “None” reads as an answer', () => {
    expect(draft(informationSecurityPolicy, 'en', { ...answers, recipients: 'None' }, { documents })).toContain(
      'Other interested parties that receive the policy:\n- None',
    );
    expect(draft(informationSecurityPolicy, 'de', { ...answers, recipients: 'Keine' }, { documents })).toContain(
      'Weitere interessierte Parteien, die die Leitlinie erhalten:\n- Keine',
    );
  });

  it('marks the scope and objectives Documents when there are none', () => {
    const content = draft(informationSecurityPolicy, 'en', answers, { documents: [] });
    expect(content).toContain('[[TODO: the title of the scope Document]]');
    expect(content).toContain('[[TODO: the title of the objectives document]]');
    expect(countGaps(content)).toBe(2);
  });
});
