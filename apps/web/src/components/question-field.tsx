import { AnswerInput, type QuestionMember } from '@/components/answer-input';
import { Field } from '@/components/field';
import { yesNoFromForm, yesNoValue } from '@/components/owner-select';
import { TableQuestion } from '@/components/table-question';
import { NativeSelect } from '@/components/ui/native-select';
import type { Answer, Question, Row } from '@/lib/drafts/types';

interface QuestionFieldProps {
  question: Question;
  value: Answer | undefined;
  onChange: (value: Answer) => void;
  members: readonly QuestionMember[];
}

const asRows = (value: Answer | undefined): readonly Row[] =>
  Array.isArray(value) ? value.filter((row): row is Row => typeof row === 'object') : [];

/** A question of the draft dialog, with the input its type takes and its hint. */
export function QuestionField({ question, value, onChange, members }: QuestionFieldProps) {
  const id = `draft-${question.id}`;
  const hintId = question.hint ? `${id}-hint` : undefined;

  if (question.type === 'table') {
    return (
      <TableQuestion
        id={id}
        label={question.label}
        hint={question.hint}
        columns={question.columns}
        rows={asRows(value)}
        onChange={onChange}
        members={members}
      />
    );
  }

  return (
    <Field label={question.label} htmlFor={id}>
      {question.type === 'yesNo' ? (
        <NativeSelect
          id={id}
          aria-describedby={hintId}
          value={yesNoValue(typeof value === 'boolean' ? value : null)}
          // Leaving it unanswered stores no answer at all, so the draft keeps a gap.
          onChange={(event) => onChange(yesNoFromForm(event.target.value) ?? '')}
        >
          <option value="">Not answered</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </NativeSelect>
      ) : (
        // Lines start as text, one per line (prefilledAnswers).
        <AnswerInput
          id={id}
          type={question.type === 'lines' ? 'longText' : question.type}
          options={question.type === 'choice' ? question.options : undefined}
          value={typeof value === 'string' ? value : ''}
          onChange={onChange}
          members={members}
          describedBy={hintId}
        />
      )}
      {question.hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {question.hint}
        </p>
      )}
    </Field>
  );
}
