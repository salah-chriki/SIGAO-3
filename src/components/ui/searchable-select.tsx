'use client';

import * as React from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { fieldBase } from './field-styles';

export interface SearchableOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  /** Id of the trigger, for `<Label htmlFor>`. */
  id?: string;
  value: string | undefined;
  onChange: (value: string) => void;
  options: SearchableOption[];
  /** Shown first and always, whatever is typed ("Tous les projets"). */
  leading?: SearchableOption;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

// Options mounted per frame while the list opens: a long list (2,658 projects for Admin on the perf data) paints at
// once and no single task blocks input for long (SIGAO-API perf/round-2, D1)
const BATCH = 200;

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * A select whose list can be searched: for long lists (projects) where the native type-ahead only matches first
 * letters. Trigger with role combobox; the open list has a search field (accents and case ignored), arrow keys,
 * Enter to choose and Escape to close.
 */
export function SearchableSelect({
  id,
  value,
  onChange,
  options,
  leading,
  placeholder = 'Sélectionner…',
  searchPlaceholder = 'Rechercher…',
  disabled,
  className,
  ...aria
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [active, setActive] = React.useState(0);
  const [count, setCount] = React.useState(BATCH);
  const listId = React.useId().replace(/:/g, '') + '-list';
  const listRef = React.useRef<HTMLUListElement>(null);

  const matches = React.useMemo(() => {
    const q = normalize(query.trim());
    const found = q ? options.filter(o => normalize(o.label).includes(q)) : options;
    return leading ? [leading, ...found] : found;
  }, [options, query, leading]);

  // Closing clears the search and the batches; a reopening starts on the first option, and a search on its first
  // match (Enter selects it; the reset option stays reachable with ArrowUp)
  const [seen, setSeen] = React.useState({ open, query });
  if (seen.open !== open || seen.query !== query) {
    setSeen({ open, query });
    if (!open) {
      setQuery('');
      setCount(BATCH);
    }
    setActive(open && leading && query.trim() ? 1 : 0);
  }

  // Mount the rest of a long list one batch per frame
  React.useEffect(() => {
    if (!open || count >= matches.length) return;
    const frame = requestAnimationFrame(() => setCount(c => c + BATCH));
    return () => cancelAnimationFrame(frame);
  }, [open, count, matches.length]);

  const shown = matches.slice(0, count);
  const selected = [leading, ...options].find(o => o?.value === value);

  const choose = (option: SearchableOption) => {
    onChange(option.value);
    setOpen(false);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = Math.min(Math.max(active + (event.key === 'ArrowDown' ? 1 : -1), 0), shown.length - 1);
      setActive(next);
      listRef.current?.children[next]?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (shown[active]) choose(shown[active]);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-haspopup="listbox"
          disabled={disabled}
          className={cn(
            // the same field as Input and the Select trigger (it used another background, no hover, and faded out
            // when disabled where the others keep the value readable)
            fieldBase,
            'flex h-10 items-center justify-between gap-2 py-2 text-left',
            className
          )}
          {...aria}
        >
          <span className={cn('min-w-0 truncate', !selected && 'text-muted-foreground')}>
            {selected?.label ?? placeholder}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[--radix-popover-trigger-width] min-w-64 max-w-[var(--radix-popover-content-available-width)] p-0"
        align="start"
      >
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            autoFocus
            value={query}
            onChange={e => {
              setQuery(e.target.value);
            }}
            onKeyDown={onKeyDown}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            aria-controls={listId}
            aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={searchPlaceholder.replace(/…$/, '')}
          className="max-h-72 overflow-y-auto overscroll-contain p-1"
        >
          {shown.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.value === value}
              onMouseDown={e => e.preventDefault()}
              onClick={() => choose(option)}
              onMouseEnter={() => setActive(index)}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm',
                index === active && 'bg-accent text-accent-foreground'
              )}
            >
              <Check
                className={cn('h-4 w-4 shrink-0', option.value === value ? 'opacity-100' : 'opacity-0')}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">{option.label}</span>
            </li>
          ))}
          {matches.length === (leading ? 1 : 0) && (
            <li className="px-2 py-3 text-center text-sm text-muted-foreground" role="presentation">
              Aucun résultat
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
