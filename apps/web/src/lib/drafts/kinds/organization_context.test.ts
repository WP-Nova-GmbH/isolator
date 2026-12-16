import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { draft } from './fixture';
import { organizationContext } from './organization_context';

const answers: Answers = {
  business: 'Acme sells handmade furniture online to customers across Europe.',
  internal: 'Small IT team\nRemote work',
  external: 'Customers ask for ISO 27001\nAttacks on online shops',
  climate: true,
  climateWhy: 'Heat waves could take down our hosting region.',
};

describe('the organizational context draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every fact and no gaps when everything is known', (language) => {
    const content = draft(organizationContext, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of [
      'Acme GmbH',
      'handmade furniture',
      '- Small IT team',
      '- Attacks on online shops',
      'Heat waves could take down our hosting region.',
      'AWS eu-central-1, Berlin office',
    ]) {
      expect(content).toContain(fact);
    }
  });

  it('counts assets and names the critical Suppliers', () => {
    expect(draft(organizationContext, 'en', answers)).toContain(
      '- Assets: 3 (Information 1, Software 1, Hardware 1)\n- Suppliers: 3, of them critical: AWS',
    );
    expect(draft(organizationContext, 'de', answers)).toContain(
      '- Assets: 3 (Informationen 1, Software 1, Hardware 1)\n- Lieferanten: 3, davon kritisch: AWS',
    );
  });

  it('states that climate change isn’t relevant only when the Member said so, and asks why', () => {
    const no = draft(organizationContext, 'en', { ...answers, climate: false, climateWhy: '' });
    expect(no).toContain('Climate change is not a relevant issue for Acme GmbH.\n[[TODO: why]]');
    const unanswered = draft(organizationContext, 'de', { ...answers, climate: undefined, climateWhy: '' });
    expect(unanswered).toContain('[[TODO: ob der Klimawandel ein relevantes Thema ist, und warum]]');
  });

  it('keeps a reason given without the yes or no, and asks only for that', () => {
    const content = draft(organizationContext, 'en', { climateWhy: 'Our server room is in a flood zone.' });
    expect(content).toContain('[[TODO: whether climate change is a relevant issue]]\nOur server room is in a flood zone.');
  });
});
