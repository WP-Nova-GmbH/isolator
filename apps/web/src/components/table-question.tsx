import { PlusIcon, XIcon } from 'lucide-react';
import { AnswerInput, type QuestionMember } from '@/components/answer-input';
import { Button } from '@/components/ui/button';
import type { Column, Row } from '@/lib/drafts/types';

interface TableQuestionProps {
  id: string;
  label: string;
  hint?: string;
  columns: readonly Column[];
  rows: readonly Row[];
  onChange: (rows: Row[]) => void;
  members: readonly QuestionMember[];
}

const emptyRow = (columns: readonly Column[]): Row =>
  Object.fromEntries(columns.map((column) => [column.id, '']));

/**
 * A question answered in rows of the same few fields, such as objectives or planned audits. Each
 * row is a group of its fields, side by side where there is room and stacked where there isn't.
 * Rows prefilled from records are suggestions: the Member edits or removes them.
 */
export function TableQuestion({ id, label, hint, columns, rows, onChange, members }: TableQuestionProps) {
  // Always one row to type into, so an empty table never looks like nothing to answer.
  const shown = rows.length > 0 ? rows : [emptyRow(columns)];
  const update = (index: number, column: string, value: string) =>
    onChange(shown.map((row, at) => (at === index ? { ...row, [column]: value } : row)));
  const remove = (index: number) => onChange(shown.filter((_, at) => at !== index));

  return (
    <fieldset className="flex min-w-0 flex-col gap-2" aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="flex flex-col gap-2">
        {shown.map((row, index) => (
          <div
            key={index}
            role="group"
            aria-label={`${label}, row ${index + 1}`}
            className="flex items-start gap-2 rounded-md border border-border p-2"
          >
            <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(min(11rem,100%),1fr))] gap-2">
              {columns.map((column) => (
                <div key={column.id} className="flex min-w-0 flex-col gap-1">
                  <span aria-hidden="true" className="text-xs text-muted-foreground">
                    {column.label}
                  </span>
                  <AnswerInput
                    id={`${id}-${index}-${column.id}`}
                    label={`${column.label}, row ${index + 1}`}
                    type={column.type}
                    options={column.type === 'choice' ? column.options : undefined}
                    value={row[column.id] ?? ''}
                    onChange={(value) => update(index, column.id, value)}
                    members={members}
                  />
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove row ${index + 1}`}
              onClick={() => remove(index)}
              className="mt-5 shrink-0"
            >
              <XIcon />
            </Button>
          </div>
        ))}
      </div>
      <div>
        <Button type="button" variant="ghost" onClick={() => onChange([...shown, emptyRow(columns)])}>
          <PlusIcon />
          Add row
        </Button>
      </div>
    </fieldset>
  );
}
