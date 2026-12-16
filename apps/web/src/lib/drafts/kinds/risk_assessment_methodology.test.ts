import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { draft, records } from './fixture';
import { riskAssessmentMethodology } from './risk_assessment_methodology';

const answers: Answers = {
  assessor: 'm1',
  triggers: 'A new site, a new main system, or a serious incident.',
};

describe('the risk assessment methodology draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every fact and no gaps when everything is known', (language) => {
    const content = draft(riskAssessmentMethodology, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Acme GmbH', 'Anna Weber', 'a serious incident', '1: Rare', '5: Severe']) {
      expect(content).toContain(fact);
    }
  });

  it('takes the bands from riskBand(), and the scales and threshold from the risk criteria', () => {
    const content = draft(riskAssessmentMethodology, 'en', answers);
    expect(content).toContain('- Low: 1–4\n- Medium: 5–9\n- High: 10–16\n- Critical: 20–25');
    expect(content).toContain('The acceptance threshold is 8.');

    const changed = draft(riskAssessmentMethodology, 'en', answers, {
      riskCriteria: {
        acceptanceThreshold: 12,
        likelihoodLevels: ['Very low', 'Low', 'Medium', 'High', 'Very high'],
        impactLevels: ['Trivial', 'Small', 'Noticeable', 'Serious', 'Threatening'],
        saved: true,
      },
    });
    expect(changed).toContain('The acceptance threshold is 12.');
    expect(changed).toContain('Likelihood:\n- 1: Very low');
    expect(changed).toContain('Impact:\n- 1: Trivial\n- 2: Small\n- 3: Noticeable\n- 4: Serious\n- 5: Threatening');
    expect(changed).not.toContain('Rare');
  });

  it('says how many risks are confirmed, and when the next assessment is due', () => {
    expect(draft(riskAssessmentMethodology, 'en', answers)).toContain('As of 2026-12-16: 3 open risks, 2 of them confirmed.');
    expect(draft(riskAssessmentMethodology, 'en', answers)).toContain('Next due: 2027-03-01.');
    expect(draft(riskAssessmentMethodology, 'de', answers)).toContain('Nächste Fälligkeit: 01.03.2027.');
    expect(draft(riskAssessmentMethodology, 'de', answers)).toContain('Offene Risiken, Stand 16.12.2026: 3, davon bestätigt: 2.');
    expect(draft(riskAssessmentMethodology, 'de', answers, { risks: records.risks.slice(0, 1) })).toContain(
      'Offene Risiken, Stand 16.12.2026: 1, davon bestätigt: 1.',
    );
    expect(draft(riskAssessmentMethodology, 'en', answers, { nextRiskAssessment: null, risks: [] })).toContain(
      'The first one has not been started yet.',
    );
  });

  it('leaves a gap while the risk criteria are still the defaults nobody saved', () => {
    const content = draft(riskAssessmentMethodology, 'en', answers, {
      riskCriteria: { ...records.riskCriteria!, saved: false },
    });
    expect(content).toContain('[[TODO: whether these criteria, still Isolator’s defaults, fit the organization');
    expect(countGaps(content)).toBe(1);
  });
});
