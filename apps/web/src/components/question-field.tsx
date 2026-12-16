import { AnswerInput, type QuestionMember } from '@/components/answer-input';
import { Field } from '@/components/field';
import { TableQuestion } from '@/components/table-question';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Answer, Question, Row } from '@/lib/drafts/types';

interface QuestionFieldProps {
  question: Question;
  value: Answer | undefined;
  onChange: (value: Answer) => void;
  members: readonly QuestionMember[];
}

const asText = (value: Answer | undefined) => (typeof value === 'string' ? value : '');
const asRows = (value: Answer | undefined): readonly Row[] =>
  Array.isArray(value) ? value.filter((row): row is Row => typeof row === 'object') : [];

/** A question of the draft dialog, with the input its type takes and its hint. */
export function QuestionField({ question, value, onChange, members }: QuestionFieldProps) {
  const id = `draft-${question.id}`;
  const hint = question.hint && <p className="text-xs text-muted-foreground">{question.hint}</p>;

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

  let input;
  switch (question.type) {
    case 'lines':
      input = (
        <Textarea id={id} value={asText(value)} onChange={(event) => onChange(event.target.value)} />
      );
      break;
    case 'yesNo':
      input = (
        <NativeSelect
          id={id}
          value={value === true ? 'yes' : value === false ? 'no' : ''}
          // Leaving it unanswered stores no answer at all, so the draft keeps a gap.
          onChange={(event) =>
            onChange(event.target.value === 'yes' ? true : event.target.value === 'no' ? false : '')
          }
        >
          <option value="">Not answered</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </NativeSelect>
      );
      break;
    case 'choice':
      input = (
        <AnswerInput
          id={id}
          type="choice"
          options={question.options}
          value={asText(value)}
          onChange={onChange}
          members={members}
        />
      );
      break;
    default:
      input = (
        <AnswerInput id={id} type={question.type} value={asText(value)} onChange={onChange} members={members} />
      );
  }

  return (
    <Field label={question.label} htmlFor={id}>
      {input}
      {hint}
    </Field>
  );
}
