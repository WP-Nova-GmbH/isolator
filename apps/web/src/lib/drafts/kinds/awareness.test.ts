import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { awareness } from './awareness';
import { doc, draft, records } from './fixture';

const answers: Answers = {
  learning: 'New staff read and sign it in their first week.',
  lastSession: '2026-09-15',
  nextSession: '2027-03-15',
  attendance: 'Sign-in list, kept with HR',
  topics: 'Phishing\nReporting incidents',
};

const documents = [...records.documents, doc('Information security policy', 'information_security_policy', true)];

describe('the awareness records draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every answer and no gaps when everything is known', (language) => {
    const content = draft(awareness, language, answers, { documents });
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Acme GmbH', 'read and sign it', 'Sign-in list, kept with HR', '- Phishing', 'Anna Weber, Ben Krause, Clara Vogel']) {
      expect(content).toContain(fact);
    }
  });

  it('names the policy in force, with its version and the day it was confirmed', () => {
    expect(draft(awareness, 'en', answers, { documents })).toContain(
      'The information security policy in force is “Information security policy”, version 1, confirmed on 2026-11-02.',
    );
    expect(draft(awareness, 'de', answers, { documents })).toContain('Version 1, bestätigt am 02.11.2026.');
  });

  it('leaves a gap while the policy has no confirmed version, or there is no policy at all', () => {
    const draftOnly = [...records.documents, doc('Information security policy', 'information_security_policy', false)];
    for (const overrides of [{ documents: draftOnly }, {}]) {
      expect(draft(awareness, 'en', answers, overrides)).toContain('2. The policy\n[[TODO: the information security policy in force]]');
      expect(draft(awareness, 'de', answers, overrides)).toContain(
        '2. Die Leitlinie\n[[TODO: die geltende Leitlinie zur Informationssicherheit]]',
      );
    }
  });

  it('writes the session dates as given, without checking them against today', () => {
    const content = draft(awareness, 'en', { ...answers, lastSession: '2027-01-10', nextSession: '2025-05-01' }, { documents });
    expect(content).toContain('Last session: 2027-01-10\nNext session: 2025-05-01');
    expect(draft(awareness, 'de', answers, { documents })).toContain('Letzte Sensibilisierung: 15.09.2026\nNächste Sensibilisierung: 15.03.2027');
  });
});
