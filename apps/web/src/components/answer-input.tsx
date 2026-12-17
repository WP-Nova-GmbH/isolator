import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { ChoiceOption, Column } from '@/lib/drafts/types';

export interface QuestionMember {
  id: string;
  name: string;
}

interface InputProps {
  id: string;
  type: Column['type'];
  options?: readonly ChoiceOption[];
  value: string;
  onChange: (value: string) => void;
  members: readonly QuestionMember[];
  /** Names an input that has no visible label of its own, such as a table cell. */
  label?: string;
  /** The id of the hint that explains it. */
  describedBy?: string;
}

/** One value: the input a question or a table column of this type takes. */
export function AnswerInput({ id, type, options = [], value, onChange, members, label, describedBy }: InputProps) {
  switch (type) {
    case 'longText':
      return (
        <Textarea id={id} aria-label={label} aria-describedby={describedBy} value={value} onChange={(event) => onChange(event.target.value)} />
      );
    case 'date':
      return (
        <Input id={id} aria-label={label} aria-describedby={describedBy} type="date" value={value} onChange={(event) => onChange(event.target.value)} />
      );
    case 'member':
      return (
        <NativeSelect id={id} aria-label={label} aria-describedby={describedBy} value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Not answered</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </NativeSelect>
      );
    case 'choice':
      return (
        <NativeSelect id={id} aria-label={label} aria-describedby={describedBy} value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Not answered</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      );
    case 'text':
      return (
        <Input id={id} aria-label={label} aria-describedby={describedBy} value={value} onChange={(event) => onChange(event.target.value)} />
      );
  }
}
