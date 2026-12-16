import type {
  Answer,
  Answers,
  ChoiceOption,
  DraftRecords,
  Language,
  PrefillInput,
  Question,
  Row,
  Wording,
} from './types';

// Reading answers for a template. Whatever the dialog sends, a template gets trimmed values and
// nothing empty, so an unanswered question is always undefined or an empty list.

export function text(answers: Answers, id: string): string | undefined {
  const value = answers[id];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** A list of lines, from a list or from text with one entry per line. */
export function lines(answers: Answers, id: string): string[] {
  const value = answers[id];
  const entries = typeof value === 'string' ? value.split('\n') : Array.isArray(value) ? value : [];
  return entries
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function yesNo(answers: Answers, id: string): boolean | undefined {
  const value = answers[id];
  return typeof value === 'boolean' ? value : undefined;
}

export function choice(
  answers: Answers,
  id: string,
  options: readonly ChoiceOption[],
): ChoiceOption | undefined {
  const value = text(answers, id);
  return options.find((option) => option.value === value);
}

/**
 * The rows of a table, cells trimmed. A row left entirely empty is dropped, a suggested one too:
 * its `suggested` key names the suggestion and is no cell.
 */
export function rows(answers: Answers, id: string): Row[] {
  const value = answers[id];
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Row => typeof row === 'object' && row !== null)
    .map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([key, cell]) => [key, typeof cell === 'string' ? cell.trim() : '']),
      ),
    )
    .filter((row) => Object.entries(row).some(([key, cell]) => key !== 'suggested' && cell));
}

/**
 * A table row the dialog suggested, with each cell the Member left as suggested written in the
 * draft's language, since the dialog is in English. The row names its suggestion under
 * `suggested`, which isn't a column: the dialog keeps it as the Member edits the row.
 */
export function suggestedInLanguage(
  row: Row,
  suggestions: Readonly<Record<string, Readonly<Record<string, Wording>>>>,
  language: Language,
): Row {
  const suggestion = row.suggested ? suggestions[row.suggested] : undefined;
  if (!suggestion) return row;
  const cells = Object.entries(suggestion).map(([column, wording]) => [
    column,
    row[column] === wording.en ? wording[language] : (row[column] ?? ''),
  ]);
  return { ...row, ...Object.fromEntries(cells) };
}

/** The name of the Member an answer or a cell holds the id of. */
export function memberName(records: DraftRecords, id: string | undefined): string | undefined {
  return id ? records.members.find((member) => member.id === id)?.name : undefined;
}

/**
 * The answers a dialog starts with: what records can tell, such as the sites from asset locations.
 * A list of lines starts as text, one entry per line, as the Member edits it.
 */
export function prefilledAnswers(
  questions: readonly Question[],
  input: PrefillInput,
): Record<string, Answer> {
  const answers: Record<string, Answer> = {};
  for (const question of questions) {
    const value = question.prefill?.(input);
    if (value === undefined) continue;
    answers[question.id] = question.type === 'lines' && Array.isArray(value) ? value.join('\n') : value;
  }
  return answers;
}
