import type { ColumnShape, QuestionShape } from '@isolator/document-kinds';
import { z } from 'zod';

// The shape of the answers Claude gives when a chat is finished, built from the kind's questions.
// It holds the types, options and columns; whether a Member id or a date is real is checked in
// the browser, which has the records (apps/web/src/lib/drafts/answers-from-chat.ts).

const MEMBER = 'The id of a Member from the records.';
const DATE = 'A date, written YYYY-MM-DD.';

function cell(column: ColumnShape): z.ZodType {
  const unknown = 'Empty when unknown.';
  switch (column.type) {
    case 'choice':
      return z.enum([...column.options.map((option) => option.value), '']).describe(`${column.label}. ${unknown}`);
    case 'member':
      return z.string().describe(`${column.label}: ${MEMBER} ${unknown}`);
    case 'date':
      return z.string().describe(`${column.label}: ${DATE} ${unknown}`);
    default:
      return z.string().describe(`${column.label}. ${unknown}`);
  }
}

function answer(question: QuestionShape): z.ZodType {
  switch (question.type) {
    case 'text':
    case 'longText':
      return z.string();
    case 'date':
      return z.string().describe(DATE);
    case 'member':
      return z.string().describe(MEMBER);
    case 'lines':
      return z.array(z.string()).describe('One entry per item.');
    case 'choice':
      return z.enum(question.options.map((option) => option.value) as [string, ...string[]]);
    case 'yesNo':
      return z.boolean();
    case 'table':
      return z
        .array(z.object(Object.fromEntries(question.columns.map((column) => [column.id, cell(column)]))))
        .describe('One row per item.');
  }
}

/** Every question gets an answer, null while the conversation hasn't settled it. */
export function answersSchema(questions: readonly QuestionShape[]) {
  return z.object(
    Object.fromEntries(
      questions.map((question) => [
        question.id,
        answer(question)
          .nullable()
          .describe([question.label, question.hint].filter(Boolean).join(' ')),
      ]),
    ),
  );
}
