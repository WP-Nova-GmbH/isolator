import { riskBand, type RiskBand } from '@/components/risk-score';
import { roleDescriptions, roleLabels, type Role } from '@/lib/members';
import { treatmentLabels, type RiskTreatment } from '@/lib/risks';
import { statusLabels, type ImplementationStatus } from '@/lib/soa';
import { reviewOutcomeLabels, type SupplierReviewOutcome } from '@/lib/suppliers';
import type { OwnedKind } from './records';
import { de } from './terms';
import type { ChoiceOption, Language, Wording } from './types';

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

/** What each Role may do in Isolator: in English as the interface says it, in German in our words. */
export const ROLE_RIGHTS: Record<Role, Wording> = {
  administrator: {
    en: roleDescriptions.administrator,
    de: `Kann alles, was die ${de.role} „${roleLabels.editor}“ kann, und verwaltet ${de.members} und Einstellungen.`,
  },
  editor: { en: roleDescriptions.editor, de: `Legt Aufzeichnungen an, ändert sie und gibt ${de.confirmations}.` },
  reviewer: {
    en: roleDescriptions.reviewer,
    de: `Liest alles und gibt ${de.confirmations}, ändert aber keine Aufzeichnungen.`,
  },
  auditor: { en: roleDescriptions.auditor, de: 'Liest alles, ändert nichts und ist für nichts verantwortlich.' },
};

const RIGHTS: Wording = { en: 'Rights', de: 'Rechte' };

/** Each Role that has Members, with their names and what the Role may do in Isolator. */
export function roleRightsLines(
  byRole: readonly { role: Role; members: readonly { name: string }[] }[],
  language: Language,
): string[] {
  return byRole.flatMap(({ role, members }) => [
    `- ${roleLabels[role]}: ${members.map((member) => member.name).join(', ')}`,
    `  ${RIGHTS[language]}: ${ROLE_RIGHTS[role][language]}`,
  ]);
}

/** How far a control is implemented, as the SoA says it. */
export const IMPLEMENTATION_STATUSES: Record<ImplementationStatus, Wording> = {
  not_started: { en: statusLabels.not_started, de: 'Nicht begonnen' },
  planned: { en: statusLabels.planned, de: 'Geplant' },
  partial: { en: statusLabels.partial, de: 'Teilweise umgesetzt' },
  implemented: { en: statusLabels.implemented, de: 'Umgesetzt' },
};

/** The outcome of a Supplier review. */
export const REVIEW_OUTCOMES: Record<SupplierReviewOutcome, Wording> = {
  no_concerns: { en: reviewOutcomeLabels.no_concerns, de: 'Keine Bedenken' },
  concerns: { en: reviewOutcomeLabels.concerns, de: 'Bedenken' },
  stop_using: { en: reviewOutcomeLabels.stop_using, de: 'Nicht mehr nutzen' },
};

/** A kind of owned record as a draft names it in a list: "risks, Suppliers". */
export const OWNED_KIND_NAMES: Record<OwnedKind, Wording> = {
  risks: { en: 'risks', de: de.risks },
  assets: { en: 'assets', de: de.assets },
  controls: { en: 'controls', de: de.controls },
  suppliers: { en: 'Suppliers', de: de.suppliers },
  incidents: { en: 'Incidents', de: de.incidents },
  nonconformities: { en: 'Nonconformities', de: de.nonconformities },
  documents: { en: 'Documents', de: de.documents },
};
