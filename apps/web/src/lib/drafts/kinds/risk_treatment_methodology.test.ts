import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { draft, records } from './fixture';
import { riskTreatmentMethodology } from './risk_treatment_methodology';

const answers: Answers = {
  acceptor: 'm1',
  progress: 'Open Tasks are reviewed every month in the ISMS meeting.',
};

describe('the risk treatment methodology draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every fact and no gaps when everything is known', (language) => {
    const content = draft(riskTreatmentMethodology, language, answers);
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Acme GmbH', 'Anna Weber', 'every month in the ISMS meeting', 'R-03 Cloud outage']) {
      expect(content).toContain(fact);
    }
  });

  it('names the four options as Isolator does, with the threshold from the criteria', () => {
    const content = draft(riskTreatmentMethodology, 'en', answers);
    expect(content).toContain('above the acceptance threshold of 8, the risk owner chooses one of four options:');
    expect(content).toMatch(/- Mitigate: .*\n- Accept: .*\n- Transfer: .*\n- Avoid: /);
    expect(draft(riskTreatmentMethodology, 'de', answers)).toMatch(/- Mindern: .*\n- Akzeptieren: .*\n- Übertragen: .*\n- Vermeiden: /);
  });

  it('points to the risk register and the SoA, and doesn’t copy them', () => {
    const content = draft(riskTreatmentMethodology, 'en', answers);
    expect(content).toContain('kept in the risk register in Isolator');
    expect(content).toContain('in the Statement of Applicability');
    expect(content).not.toContain('A.5.31');
    expect(content).not.toContain('Ransomware');
  });

  it('counts the treatments, and names the treated risks still above the threshold', () => {
    const content = draft(riskTreatmentMethodology, 'en', answers);
    expect(content).toContain('as of 2026-12-16:\n- Mitigate: 1\n- Accept: 1\n- No treatment chosen yet: 1');
    expect(content).toContain('Still above the acceptance threshold after treatment:\n- R-03 Cloud outage');
    const treatedBelow = records.risks.map((risk) => ({ ...risk, aboveThreshold: false }));
    expect(draft(riskTreatmentMethodology, 'en', answers, { risks: treatedBelow })).toContain(
      'No treated risk is still above the acceptance threshold.',
    );
  });

  it('doesn’t call a risk still above the threshold before it is rated after treatment', () => {
    const unrated = { ...records.risks[0], ref: 'R-04', title: 'Phishing', residualBand: null, aboveThreshold: true };
    const content = draft(riskTreatmentMethodology, 'de', answers, { risks: [...records.risks, unrated] });
    expect(content).toContain('Nach der Behandlung noch über der Akzeptanzschwelle:\n- R-03 Cloud outage\n\n');
    expect(content).toContain('Mit Behandlung, aber noch ohne Einstufung nach der Behandlung:\n- R-04 Phishing');
  });

  it('marks who may accept a remaining risk, and how progress is reviewed', () => {
    const content = draft(riskTreatmentMethodology, 'en', {});
    expect(content).toContain('needs the approval of [[TODO: who]], in addition to the risk owner’s Confirmation.');
    expect(countGaps(content)).toBe(2);
  });
});
