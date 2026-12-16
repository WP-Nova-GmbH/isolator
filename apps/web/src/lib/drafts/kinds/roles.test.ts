import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { draft, records } from './fixture';
import { roles } from './roles';

const answers: Answers = {
  management: 'Jana Schulz, Managing Director',
  lead: 'm1',
  reporter: 'm2',
  deputies: [{ role: 'Information security officer', deputy: 'm2' }],
};

/** Every asset and Supplier has an owner. */
const allOwned = {
  assets: records.assets.map((asset) => ({ ...asset, ownerId: asset.ownerId ?? 'm1' })),
  suppliers: records.suppliers.map((supplier) => ({ ...supplier, ownerId: supplier.ownerId ?? 'm1' })),
};

describe('the roles and responsibilities draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every person and no gaps when everything is known and owned', (language) => {
    const content = draft(roles, language, answers, allOwned);
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Acme GmbH', 'Jana Schulz, Managing Director', 'Anna Weber', 'Ben Krause', 'Clara Vogel']) {
      expect(content).toContain(fact);
    }
  });

  it('names who leads the ISMS, who reports, and their deputies', () => {
    const content = draft(roles, 'en', answers);
    expect(content).toContain('- Role: Information security officer\n  Person: Anna Weber\n');
    expect(content).toContain('- Role: Reporting to the management\n  Person: Ben Krause\n');
    expect(content).toContain('Deputies:\n- Role: Information security officer\n  Deputy: Ben Krause');
    expect(draft(roles, 'de', answers)).toContain('- Rolle: Informationssicherheitsbeauftragte/r (ISB)\n  Person: Anna Weber\n');
  });

  it('says what each Role may do in Isolator, in the draft’s language', () => {
    expect(draft(roles, 'en', answers)).toContain(
      '- Administrator: Anna Weber\n  Rights: Does everything an Editor does, and manages Members and settings.',
    );
    expect(draft(roles, 'de', answers)).toContain(
      '- Reviewer: Clara Vogel\n  Rechte: Liest alles und gibt Bestätigungen, ändert aber keine Aufzeichnungen.',
    );
  });

  it('lists what each Member owns, from the records', () => {
    expect(draft(roles, 'en', answers)).toContain(
      [
        '- Anna Weber',
        '  Risks: R-02 Laptop theft',
        '  Assets, as business owner: Customer database',
        '  Controls in the Statement of Applicability: A.5.31',
        '  Suppliers: Personio',
        '- Ben Krause',
        '  Risks: R-01 Ransomware on the file server, R-03 Cloud outage',
        '  Assets, as business owner: Web shop',
        '  Assets, as technical owner: Customer database, Laptops, Web shop',
        '  Suppliers: AWS',
      ].join('\n'),
    );
  });

  it('lists what nobody owns, each with a gap', () => {
    const content = draft(roles, 'en', answers);
    expect(content).toContain(
      'Nobody owns these yet:\n- Laptops (asset): [[TODO: who owns it]]\n- Lexware (Supplier): [[TODO: who owns it]]',
    );
    expect(countGaps(content)).toBe(2);
  });

  it('marks the people nobody named', () => {
    const content = draft(roles, 'en', {}, allOwned);
    expect(content).toContain('Person: [[TODO: who leads the ISMS]]');
    expect(content).toContain('Person: [[TODO: who reports to the management]]');
    expect(content).toContain('[[TODO: who the management is]]');
    expect(content).toContain('[[TODO: the deputies for these roles, or that there are none]]');
    expect(countGaps(content)).toBe(4);
  });
});
