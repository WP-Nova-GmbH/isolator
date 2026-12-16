import type { DocumentKind } from '@isolator/document-kinds';
import type { AssetType } from '@/lib/assets';
import type { Role } from '@/lib/members';
import type { SupplierCriticality } from '@/lib/suppliers';

// A draft is written from three sources: the Organization's records, the Member's answers to a
// few questions, and a template in Isolator's own words. See spec/SPEC-document-drafts.md.

export type Language = 'en' | 'de';

export const LANGUAGES: readonly { id: Language; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
];

/** Text in each language a draft can be written in. */
export type Wording = Readonly<Record<Language, string>>;

export interface DraftMember {
  id: string;
  name: string;
  role: Role;
}

export interface DraftAsset {
  name: string;
  type: AssetType;
  /** Free text, such as "Berlin office" or "AWS eu-central-1". Empty when nobody entered one. */
  location: string;
  address: string;
}

export interface DraftSupplier {
  ref: string;
  name: string;
  provides: string;
  criticality: SupplierCriticality | null;
  handlesPersonalData: boolean | null;
}

export interface DraftSoaEntry {
  ref: string;
  applicable: boolean;
}

export interface DraftDocument {
  title: string;
  kind: DocumentKind;
  /** Has a confirmed version in force. */
  inForce: boolean;
}

/**
 * What a draft may draw on: active records only, sorted, as plain values. A template never fetches
 * anything; what it doesn't list in `needs` stays empty.
 */
export interface DraftRecords {
  organizationName: string;
  members: readonly DraftMember[];
  assets: readonly DraftAsset[];
  suppliers: readonly DraftSupplier[];
  soa: readonly DraftSoaEntry[];
  /** When the next Risk assessment is due. Null before the first one. */
  nextRiskAssessment: string | null;
  documents: readonly DraftDocument[];
}

/** The records a template asks to be loaded. Members and the Organization name always are. */
export type RecordSource = 'assets' | 'suppliers' | 'soa' | 'riskAssessments' | 'documents';

/** A table row: a value per column id. A Member column holds the Member's id. */
export type Row = Readonly<Record<string, string>>;

export type Answer = string | readonly string[] | boolean | readonly Row[];

/** By question id. A question left empty has no entry, or an empty one. */
export type Answers = Readonly<Record<string, Answer | undefined>>;

export interface PrefillInput {
  records: DraftRecords;
  /** yyyy-mm-dd */
  today: string;
}

type Prefill<T> = (input: PrefillInput) => T | undefined;

export interface ChoiceOption {
  value: string;
  /** In the dialog, which is English like the rest of the interface. */
  label: string;
  /** In the draft. */
  wording: Wording;
}

interface QuestionBase {
  id: string;
  /** English, like the rest of the interface. */
  label: string;
  hint?: string;
}

export type Column = {
  id: string;
  label: string;
} & (
  | { type: 'text' | 'longText' | 'date' | 'member' }
  | { type: 'choice'; options: readonly ChoiceOption[] }
);

export type Question = QuestionBase &
  (
    | { type: 'text' | 'longText' | 'date' | 'member'; prefill?: Prefill<string> }
    | { type: 'lines'; prefill?: Prefill<readonly string[]> }
    | { type: 'choice'; options: readonly ChoiceOption[]; prefill?: Prefill<string> }
    | { type: 'yesNo'; prefill?: Prefill<boolean> }
    | { type: 'table'; columns: readonly Column[]; prefill?: Prefill<readonly Row[]> }
  );

export interface DraftInput {
  records: DraftRecords;
  answers: Answers;
  /** yyyy-mm-dd. A template never reads the clock, so the same input gives the same text. */
  today: string;
}

export interface DraftTemplate {
  kind: DocumentKind;
  needs: readonly RecordSource[];
  questions: readonly Question[];
  title: Wording;
  draft: Readonly<Record<Language, (input: DraftInput) => string>>;
}
