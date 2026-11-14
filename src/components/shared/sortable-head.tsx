'use client';

import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { TableHead } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { SortState } from '@/hooks/use-url-sort';

/**
 * A column header that sorts the list: the header's text is a button, `aria-sort` says the current order to screen
 * readers, and the arrow says it to everyone else (a neutral double arrow while the column is not the sort).
 */
export function SortableHead({
  sortKey,
  sort,
  onSort,
  children,
  /** What ascending means for this column, for the button's title: "du plus ancien au plus récent" */
  ascending,
  descending,
  className,
  align = 'left',
}: {
  sortKey: string;
  sort: SortState | null;
  onSort: (key: string) => void;
  children: ReactNode;
  ascending: string;
  descending: string;
  className?: string;
  align?: 'left' | 'right';
}) {
  const active = sort?.key === sortKey ? sort.direction : null;
  const Icon = active === 'asc' ? ArrowUp : active === 'desc' ? ArrowDown : ArrowUpDown;
  // What the next click does
  const next =
    active === null ? `Trier ${ascending}` : active === 'asc' ? `Trier ${descending}` : 'Revenir à l’ordre par défaut';
  return (
    <TableHead
      className={className}
      aria-sort={active === 'asc' ? 'ascending' : active === 'desc' ? 'descending' : undefined}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        title={next}
        className={cn(
          '-mx-1 inline-flex items-center gap-1 whitespace-nowrap rounded-sm px-1 py-1 font-medium hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          align === 'right' && 'flex-row-reverse',
          active && 'text-foreground'
        )}
      >
        {children}
        <Icon className={cn('h-4 w-4 shrink-0', !active && 'text-muted-foreground')} aria-hidden="true" />
      </button>
    </TableHead>
  );
}
