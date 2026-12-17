import type { Answers, Column, DraftRecords, Question, Answer, Row } from './types';

// The answers Claude gives when a chat is finished, checked against the questions and the
// records before a template sees them. The API's schema already holds their shape; only the
// records can tell whether a Member exists. Anything that doesn't fit is dropped, so the draft
// shows a gap there instead of a guess.

const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

/** The draft is laid out line by line, so a line break Claude puts in a one-line answer would break it. */
const oneLine = (value: string) => value.replace(/\s*\n\s*/g, ' ').trim();

/** A cell, or a question asked like one. Empty when it doesn't fit. */
function cell(column: Column, value: unknown, records: DraftRecords): string {
  if (typeof value !== 'string') return '';
  const trimmed = column.type === 'longText' ? value.trim() : oneLine(value);
  switch (column.type) {
    case 'choice':
      return column.options.some((option) => option.value === trimmed) ? trimmed : '';
    case 'member':
      return records.members.some((member) => member.id === trimmed) ? trimmed : '';
    case 'date':
      return isDate(trimmed) ? trimmed : '';
    default:
      return trimmed;
  }
}

/** The suggestions a table was prefilled with, by their `suggested` id. */
function suggestionsIn(prefilled: Answer | undefined): Set<string> {
  return new Set(
    Array.isArray(prefilled)
      ? prefilled.flatMap((row: Row | string) => (typeof row === 'object' && row.suggested ? [row.suggested] : []))
      : [],
  );
}

function answer(question: Question, value: unknown, records: DraftRecords, prefilled: Answer | undefined): Answer | undefined {
  // A list or table Claude gave stays, even empty: the Member said there are none, which must not
  // bring back what the records prefilled. Null is for a question the chat didn't settle.
  switch (question.type) {
    case 'text':
    case 'longText':
    case 'date':
    case 'member':
    case 'choice':
      return cell(question, value, records) || undefined;
    case 'yesNo':
      return typeof value === 'boolean' ? value : undefined;
    case 'lines':
      return Array.isArray(value)
        ? value
            .filter((entry): entry is string => typeof entry === 'string')
            .flatMap((entry) => entry.split('\n'))
            .map((entry) => entry.trim())
            .filter(Boolean)
        : undefined;
    case 'table': {
      if (!Array.isArray(value)) return undefined;
      // A row keeps the suggestion it started from, so its cells left as suggested draft in the
      // Document's language as they would from the questionnaire. Any other `suggested` is dropped.
      const suggestions = suggestionsIn(prefilled);
      return value
        .filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null)
        .flatMap((row): Row[] => {
          const cells = Object.fromEntries(
            question.columns.map((column) => [column.id, cell(column, row[column.id], records)]),
          );
          if (!Object.values(cells).some(Boolean)) return [];
          const { suggested } = row;
          return [typeof suggested === 'string' && suggestions.has(suggested) ? { suggested, ...cells } : cells];
        });
    }
  }
}

/**
 * The answers Claude gave that fit their questions and the records, by question id. A table row
 * keeps its `suggested` id only when it names one of the rows the table was prefilled with.
 */
export function answersFromChat(
  questions: readonly Question[],
  value: unknown,
  records: DraftRecords,
  prefilled: Answers = {},
): Record<string, Answer> {
  if (typeof value !== 'object' || value === null) return {};
  const given = value as Record<string, unknown>;
  return Object.fromEntries(
    questions.flatMap((question) => {
      const checked = answer(question, given[question.id], records, prefilled[question.id]);
      return checked === undefined ? [] : [[question.id, checked]];
    }),
  );
}
