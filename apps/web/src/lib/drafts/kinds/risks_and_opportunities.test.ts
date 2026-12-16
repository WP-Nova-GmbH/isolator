import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers, DraftDocument } from '../types';
import { doc, draft, records } from './fixture';
import { risksAndOpportunities } from './risks_and_opportunities';

const answers: Answers = {
  ismsRisks: 'Only one person knows the ISMS',
  opportunities: 'The certificate wins tenders',
  actions: [{ action: 'Train a deputy', owner: 'm2', check: 'Deputy runs one Risk assessment' }],
};

const documents: DraftDocument[] = [
  ...records.documents,
  doc('Context of Acme', 'organization_context', true),
  doc('Our interested parties', 'interested_parties', true),
];

describe('the risks and opportunities draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every fact and no gaps when everything is known', (language) => {
    const content = draft(risksAndOpportunities, language, answers, { documents });
    expect(countGaps(content)).toBe(0);
    for (const fact of [
      'Context of Acme',
      'Our interested parties',
      'Only one person knows the ISMS',
      'The certificate wins tenders',
      'Train a deputy',
      'Ben Krause',
    ]) {
      expect(content).toContain(fact);
    }
  });

  it('keeps risks to information in the risk register, and lists those still above the threshold', () => {
    const content = draft(risksAndOpportunities, 'en', answers, { documents });
    expect(content).toContain('assessed and treated in the risk register in Isolator, not in this document');
    expect(content).toContain(
      'Risks above the acceptance threshold of 8, as of 2026-12-16:\n- R-02 Laptop theft (Medium), owner: Anna Weber\n- R-03 Cloud outage (High), owner: Ben Krause',
    );
    expect(content).not.toContain('R-01');
    expect(draft(risksAndOpportunities, 'de', answers, { documents })).toContain(
      '- R-02 Laptop theft (Mittel), Risikoeigentümer: Anna Weber',
    );
  });

  it('says when no risk is above the threshold, and when the register is still empty', () => {
    const below = records.risks.map((risk) => ({ ...risk, aboveThreshold: false }));
    expect(draft(risksAndOpportunities, 'en', answers, { documents, risks: below })).toContain(
      'As of 2026-12-16, no risk is above the acceptance threshold of 8.',
    );
    expect(draft(risksAndOpportunities, 'en', answers, { documents, risks: [] })).toContain(
      '[[TODO: the risks to information: the risk register is still empty]]',
    );
  });

  it('marks the basis Documents and the answers when they are missing', () => {
    const content = draft(risksAndOpportunities, 'de', {}, { documents: [] });
    expect(content).toContain(
      'Es baut auf den Dokumenten [[TODO: Titel des Dokuments der Art „Organisationskontext“]] und [[TODO: Titel des Dokuments der Art „Interessierte Parteien“]] auf.',
    );
    expect(countGaps(content)).toBe(5);
  });
});
