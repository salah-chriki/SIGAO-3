'use client';

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Filter, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';

/**
 * The filter panel every list shares: the controls side by side (stacked on a phone), and the reset button once a
 * filter narrows the list. A `search` landmark, so screen-reader users can jump to it.
 */
export function FilterBar({
  label,
  activeCount,
  onReset,
  children,
  className,
}: {
  /** What is filtered, for the landmark: « Filtrer les appels d’offres » */
  label: string;
  activeCount: number;
  onReset: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="search"
      aria-label={label}
      className={cn(
        // the controls wrap onto a second row rather than shrink until their values are cut off
        'mb-4 flex flex-col gap-4 rounded-lg border bg-muted-subtle p-4 md:flex-row md:flex-wrap md:items-end md:[&>div]:min-w-44',
        className
      )}
    >
      {children}
      {activeCount > 0 && <ResetFiltersButton count={activeCount} onReset={onReset} className="md:self-end" />}
    </div>
  );
}

export function ResetFiltersButton({
  count,
  onReset,
  className,
}: {
  count: number;
  onReset: () => void;
  className?: string;
}) {
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onReset} className={cn('shrink-0', className)}>
      <X aria-hidden="true" />
      Réinitialiser{count > 1 ? ` (${count})` : ''}
      <span className="sr-only"> les filtres</span>
    </Button>
  );
}

/**
 * The list's count after filtering, announced to screen readers when it changes: « 12 résultats ». Empty when
 * nothing matches: the list's empty state says it.
 */
export function ResultCount({
  total,
  loading,
  className,
}: {
  total: number | null;
  loading?: boolean;
  className?: string;
}) {
  return (
    <p role="status" aria-live="polite" className={cn('mb-2 text-sm text-muted-foreground', className)}>
      {/* none: the empty state below says so (and announces it), so it isn't said twice */}
      {total === null || loading ? 'Recherche…' : total === 0 ? '' : `${total} résultat${total > 1 ? 's' : ''}`}
    </p>
  );
}

/**
 * An empty list: when filters are on, it says no row matches them and offers to clear them; otherwise that there is
 * nothing yet. The two cases used to read the same, which sent users looking for data that was only filtered out.
 */
export function NoResults({
  filtered,
  onReset,
  emptyTitle,
  emptyDescription,
  noMatchDescription,
  icon,
}: {
  filtered: boolean;
  onReset: () => void;
  emptyTitle: string;
  emptyDescription?: ReactNode;
  noMatchDescription: ReactNode;
  icon?: LucideIcon;
}) {
  if (!filtered) return <EmptyState title={emptyTitle} description={emptyDescription} icon={icon} />;
  return (
    <EmptyState
      title="Aucun résultat"
      description={noMatchDescription}
      icon={Filter}
      action={
        <Button type="button" variant="outline" size="sm" onClick={onReset}>
          <X aria-hidden="true" />
          Réinitialiser les filtres
        </Button>
      }
    />
  );
}
