import { riskBand, type RiskBand } from '@/components/risk-score';
import { treatmentLabels, type RiskTreatment } from '@/lib/risks';
import type { ChoiceOption, Wording } from './types';

// Choices and wording several kinds share.

/** How often a Document is reviewed, for the kinds that ask. */
export const REVIEW_INTERVALS: readonly ChoiceOption[] = [
  { value: 'quarterly', label: 'Every quarter', wording: { en: 'every quarter', de: 'vierteljährlich' } },
  { value: 'half-yearly', label: 'Every six months', wording: { en: 'every six months', de: 'halbjährlich' } },
  { value: 'yearly', label: 'Every year', wording: { en: 'once a year', de: 'jährlich' } },
];

/** A risk band as a draft names it. English as the interface does. */
export const RISK_BANDS: Record<RiskBand, Wording> = {
  low: { en: 'Low', de: 'Niedrig' },
  medium: { en: 'Medium', de: 'Mittel' },
  high: { en: 'High', de: 'Hoch' },
  critical: { en: 'Critical', de: 'Kritisch' },
};

/** A treatment option as a draft names it. */
export const RISK_TREATMENTS: Record<RiskTreatment, Wording> = {
  mitigate: { en: treatmentLabels.mitigate, de: 'Mindern' },
  accept: { en: treatmentLabels.accept, de: 'Akzeptieren' },
  transfer: { en: treatmentLabels.transfer, de: 'Übertragen' },
  avoid: { en: treatmentLabels.avoid, de: 'Vermeiden' },
};

/**
 * The scores each band covers on the 5 × 5 matrix, worked out from riskBand() so a draft never
 * keeps its own copy of the limits: Low 1–4, Medium 5–9, High 10–16, Critical 20–25.
 */
export function riskBandRanges(): { band: RiskBand; from: number; to: number }[] {
  const levels = [1, 2, 3, 4, 5];
  const scores = [...new Set(levels.flatMap((l) => levels.map((i) => l * i)))].sort((a, b) => a - b);
  const ranges: { band: RiskBand; from: number; to: number }[] = [];
  for (const score of scores) {
    const band = riskBand(score);
    const last = ranges.at(-1);
    if (last?.band === band) last.to = score;
    else ranges.push({ band, from: score, to: score });
  }
  return ranges;
}
