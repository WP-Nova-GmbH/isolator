import {
  DOCUMENT_KIND_CATEGORIES,
  DOCUMENT_KINDS,
  documentKind,
  documentKindRefs,
  type DocumentKind,
  type DocumentKindCategoryEntry,
} from '@isolator/document-kinds';
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { Ref } from '@/components/table-parts';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

const ALL = 'all';

/** A category heading: "A.8 Technological controls". */
function categoryHeading(category: DocumentKindCategoryEntry) {
  return category.ref ? `${category.ref} ${category.label}` : category.label;
}

const groups = DOCUMENT_KIND_CATEGORIES.map((category) => ({
  category,
  heading: categoryHeading(category),
  kinds: DOCUMENT_KINDS.filter((kind) => kind.category === category.id).map((kind) => ({
    ...kind,
    refs: documentKindRefs(kind),
  })),
}));

/** What a search looks through for each kind: its name and category, and its references. */
const searchable = new Map(
  groups.flatMap(({ heading, kinds }) =>
    kinds.map((kind) => [
      kind.id as string,
      {
        text: `${kind.label} ${heading}`.toLowerCase(),
        refs: kind.refs.map((ref) => ref.toLowerCase()),
      },
    ]),
  ),
);

/** "5.2" is clause 5.2 or A.5.2, "8.13" is A.8.13, and "9.2" takes in 9.2.2. */
function namesRef(word: string, ref: string) {
  return [word, `a.${word}`].some((name) => ref === name || ref.startsWith(`${name}.`));
}

/**
 * Every word typed has to appear in the kind's name or category, or name one of its references.
 * A word that is only part of a reference ("5.2" in A.5.23) still finds it, ranked below.
 */
function score(value: string, search: string, keywords: string[] = []) {
  const kind = searchable.get(value) ?? { text: keywords.join(' ').toLowerCase(), refs: [] };
  let result = 1;
  for (const word of search.toLowerCase().split(/\s+/).filter(Boolean)) {
    if (kind.text.includes(word) || kind.refs.some((ref) => namesRef(word, ref))) continue;
    if (!kind.refs.some((ref) => ref.includes(word))) return 0;
    result = 0.5;
  }
  return result;
}

interface DocumentKindSelectProps {
  id?: string;
  /** Sends the kind with the form it sits in, under this name. */
  name?: string;
  /** The kind shown, for a select kept elsewhere such as in the URL. */
  value?: DocumentKind | null;
  defaultValue?: DocumentKind | null;
  onChange?: (kind: DocumentKind | null) => void;
  /** Offers this first, choosing no kind: "All kinds" on a filter. */
  allLabel?: string;
  /** Shown while no kind is chosen. */
  placeholder?: string;
  className?: string;
}

/**
 * Picks a Document kind from the catalog: grouped by clause and Annex A theme, searchable by name
 * or reference, and driven by the keyboard like a select.
 */
export function DocumentKindSelect({
  id,
  name,
  value,
  defaultValue = null,
  onChange,
  allLabel,
  placeholder = 'Choose a kind',
  className,
}: DocumentKindSelectProps) {
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(defaultValue);
  const selected = value === undefined ? own : value;
  const entry = selected ? documentKind(selected) : undefined;
  const refs = entry ? documentKindRefs(entry) : [];

  function choose(kind: DocumentKind | null) {
    setOwn(kind);
    setOpen(false);
    if (kind !== selected) onChange?.(kind);
  }

  // Opens on the arrow keys too, as a select does.
  function onTriggerKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    }
  }

  return (
    // Modal, so the list scrolls inside a dialog and the page behind it doesn't.
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          onKeyDown={onTriggerKeyDown}
          className={cn(
            'flex h-9 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-surface py-1 pr-2.5 pl-2.5 text-left text-base shadow-xs transition-colors focus-visible:border-ring focus-visible:outline-3 focus-visible:outline-offset-0 focus-visible:outline-ring/30 md:text-sm',
            className,
          )}
        >
          <span className={cn('min-w-0 truncate', !entry && 'text-muted-foreground')}>
            {entry?.label ?? allLabel ?? placeholder}
          </span>
          {refs.length > 0 && (
            <Ref className="hidden min-w-0 truncate text-xs sm:inline">{refs.join(' ')}</Ref>
          )}
          <ChevronsUpDownIcon
            aria-hidden="true"
            className="ml-auto size-4 shrink-0 text-muted-foreground"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent collisionPadding={8} className="w-[min(28rem,calc(100vw-1rem))] p-0">
        <Command filter={score} defaultValue={selected ?? (allLabel ? ALL : undefined)} loop>
          <CommandInput placeholder="Search by name or reference, e.g. A.8.13" />
          <CommandList aria-label="Document kinds">
            <CommandEmpty>No kind matches.</CommandEmpty>
            {allLabel && (
              <CommandGroup>
                <CommandItem value={ALL} keywords={[allLabel]} onSelect={() => choose(null)}>
                  <CheckIcon className={cn(selected ? 'opacity-0' : 'opacity-100')} />
                  {allLabel}
                </CommandItem>
              </CommandGroup>
            )}
            {groups.map(({ category, heading, kinds }) => (
              <CommandGroup key={category.id} heading={heading}>
                {kinds.map((kind) => (
                  <CommandItem
                    key={kind.id}
                    value={kind.id}
                    onSelect={() => choose(kind.id)}
                  >
                    <CheckIcon className={cn(kind.id === selected ? 'opacity-100' : 'opacity-0')} />
                    <span className="min-w-0 flex-1">{kind.label}</span>
                    {kind.refs.length > 0 && (
                      <Ref className="max-w-1/2 text-right text-xs">{kind.refs.join(' ')}</Ref>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
      {name && <input type="hidden" name={name} value={selected ?? ''} />}
    </Popover>
  );
}
