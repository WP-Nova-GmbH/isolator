import { useId } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { LIST_FILTERS, useListFilter, type ListFilter } from '@/lib/table-params';
import { cn } from '@/lib/utils';

export interface FilterOption {
  value: string;
  label: string;
}

interface FilterSelectProps {
  name: ListFilter;
  /** Names the select for screen readers: "Type". */
  label: string;
  /** The option that filters nothing: "All types". */
  allLabel: string;
  options: FilterOption[];
}

/**
 * A select that narrows a list, kept in the URL (`?type=hardware`) so a filtered list can be
 * linked to. A value the options don't have, such as an old link's, filters nothing.
 */
export function FilterSelect({ name, label, allLabel, options }: FilterSelectProps) {
  const id = useId();
  const [value, setValue] = useListFilter(name);
  const known = options.some((option) => option.value === value);

  return (
    <div className="w-full sm:w-44">
      <Label htmlFor={id} className="sr-only">
        {label}
      </Label>
      <NativeSelect
        id={id}
        value={known ? value : ''}
        onChange={(event) => setValue(event.target.value)}
        className={cn(!known && 'text-muted-foreground')}
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/** The value of a select filter, or '' when the URL has none or one the options don't have. */
export function useFilterValue(name: ListFilter, options: FilterOption[]) {
  const [value] = useListFilter(name);
  return options.some((option) => option.value === value) ? value : '';
}

/** Removes every select filter, keeping the tab, search and sort. Shown only while one is set. */
export function ClearFilters() {
  const [params, setParams] = useSearchParams();
  if (!LIST_FILTERS.some((name) => params.has(name))) return null;

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={() =>
        setParams(
          (current) => {
            const next = new URLSearchParams(current);
            for (const name of [...LIST_FILTERS, 'page']) next.delete(name);
            return next;
          },
          { preventScrollReset: true },
        )
      }
    >
      Clear filters
    </Button>
  );
}
