import { gap } from './gaps';
import type { Language, Row } from './types';

// The layout every draft shares. Content is plain text shown in a proportional font, so there are
// numbered headings, short paragraphs and `-` lists, and never columns lined up with spaces.

/** "2. Sites" */
export function heading(number: number, title: string): string {
  return `${number}. ${title}`;
}

export function bullets(items: readonly string[]): string[] {
  return items.map((item) => `- ${item}`);
}

/** The items as a list, or a gap saying what is missing when there are none. */
export function bulletsOrGap(items: readonly string[], missing: string): string[] {
  return items.length ? bullets(items) : [gap(missing)];
}

/**
 * A yes or no and the rows or text that go with a yes. What was given says yes by itself. After a
 * no it is kept anyway, below a gap asking which is right, so nothing the Member typed is dropped.
 */
export function yesNoAndDetails(
  answer: boolean | undefined,
  details: readonly string[],
  w: { no: string; missing: string; yesMissing: string; contradicted: string },
): string[] {
  if (answer === false) return details.length ? [gap(w.contradicted), ...details] : [w.no];
  return details.length ? [...details] : [gap(answer ? w.yesMissing : w.missing)];
}

/**
 * Common practice the draft suggests, never a fact about the Organization: the Member keeps it
 * or deletes it. The text follows a colon, so in German it starts with a capital.
 */
export function suggestion(language: Language, text: string): string {
  return language === 'en' ? `Suggestion, keep or delete: ${text}` : `Vorschlag, behalten oder löschen: ${text}`;
}

export interface BlockField {
  id: string;
  /** In the draft's language: "Reason". */
  label: string;
  /** What a gap says when the cell is empty, in the draft's language: "the reason". */
  missing: string;
  /** How a stored value reads, such as a Member's name for their id or a choice's wording. */
  show?: (value: string) => string | undefined;
}

/**
 * A table's rows as blocks of labelled lines, one block per row:
 *
 *     - Exclusion: Payroll
 *       Reason: [[TODO: the reason]]
 */
export function blocks(rows: readonly Row[], fields: readonly BlockField[]): string[] {
  return rows.flatMap((row) =>
    fields.map(
      (field, index) =>
        `${index === 0 ? '- ' : '  '}${field.label}: ${shown(field, row[field.id]) || gap(field.missing)}`,
    ),
  );
}

function shown(field: BlockField, value: string | undefined) {
  return value && field.show ? field.show(value) : value;
}

/** The sections of a draft, each a list of lines, separated by an empty line. */
export function compose(sections: readonly (readonly string[])[]): string {
  return sections
    .filter((section) => section.length > 0)
    .map((section) => section.join('\n'))
    .join('\n\n');
}

/** A yyyy-mm-dd date as the language writes it: 2026-12-16, or 16.12.2026 in German. */
export function date(language: Language, iso: string): string {
  if (language === 'en') return iso;
  const [year, month, day] = iso.split('-');
  return `${day}.${month}.${year}`;
}
