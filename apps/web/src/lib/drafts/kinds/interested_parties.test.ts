import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { draft } from './fixture';
import { interestedParties } from './interested_parties';

const answers: Answers = {
  customers: [{ party: 'Business customers', requirements: 'ISO 27001 certificate', addressed: 'yes' }],
  staff: [{ party: 'Employees', requirements: 'Protection of their personal data', addressed: 'partly' }],
  owners: [{ party: 'Founders', requirements: 'Continuity of the business', addressed: 'yes' }],
  authorities: [{ party: 'Data protection authority', requirements: 'Breach notice', addressed: 'yes' }],
  climate: false,
};

describe('the interested parties draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every party and no gaps when everything is known', (language) => {
    const content = draft(interestedParties, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Business customers', 'ISO 27001 certificate', 'Founders', 'Data protection authority']) {
      expect(content).toContain(fact);
    }
  });

  it('writes the choice in the draft’s language', () => {
    expect(draft(interestedParties, 'en', answers)).toContain('  Addressed through the ISMS: Partly');
    expect(draft(interestedParties, 'de', answers)).toContain('  Im ISMS berücksichtigt: Teilweise');
  });

  it('lists the Suppliers, marking those that handle personal data', () => {
    const content = draft(interestedParties, 'en', answers);
    expect(content).toContain('- AWS, Cloud hosting, handles personal data\n- Lexware, Accounting software\n- Personio, HR software, handles personal data');
  });

  it('leaves out other parties when there are none, and shows them when there are', () => {
    expect(draft(interestedParties, 'en', answers)).not.toContain('Other interested parties');
    const withOthers = draft(interestedParties, 'en', {
      ...answers,
      others: [{ party: 'Insurer', requirements: 'Backups tested yearly', addressed: 'yes' }],
    });
    expect(withOthers).toContain('Other interested parties\n- Party: Insurer');
  });

  it('marks a group nobody answered, and climate requirements left open', () => {
    const content = draft(interestedParties, 'en', { ...answers, owners: [], climate: true });
    expect(content).toContain('[[TODO: the owners and what they require]]');
    expect(content).toContain('[[TODO: which climate-related requirements, and whose]]');
    expect(draft(interestedParties, 'en', answers)).toContain(
      'None of these parties has requirements related to climate change.',
    );
  });

  it('keeps climate requirements named without the yes, or after a no', () => {
    const climateWhich = 'Our bank asks for a CO2 report.';
    expect(draft(interestedParties, 'en', { climateWhich })).toContain(`Climate-related requirements\n${climateWhich}`);
    expect(draft(interestedParties, 'de', { climate: false, climateWhich })).toContain(
      `[[TODO: ob diese Anforderungen gelten, da die Antwort war, dass keine Partei welche zum Klimawandel hat]]\n${climateWhich}`,
    );
  });
});
