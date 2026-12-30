'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** The first `step` items of a list, and `step` more each time `more` is called. A new `resetKey` starts again. */
export function useShowMore<T>(items: readonly T[], step: number, resetKey = '') {
  const [shown, setShown] = useState({ key: resetKey, count: step });
  const count = shown.key === resetKey ? shown.count : step;
  return {
    visible: items.slice(0, count),
    remaining: Math.max(0, items.length - count),
    more: () => setShown({ key: resetKey, count: count + step }),
  };
}

/** « Afficher plus (12 restants) » under a list cut short. Nothing once the whole list is shown. */
export function ShowMoreButton({
  remaining,
  onClick,
  feminine = false,
  label,
  className,
}: {
  remaining: number;
  onClick: () => void;
  /** « restantes » : the items are feminine (divisions, réponses) */
  feminine?: boolean;
  /** What the list holds, for screen readers when the page has several lists: « divisions de la DAF » */
  label?: string;
  className?: string;
}) {
  if (remaining <= 0) return null;
  return (
    <div className={cn('flex justify-center pt-3', className)}>
      <Button type="button" variant="outline" size="sm" onClick={onClick}>
        Afficher plus
        {label && <span className="sr-only"> : {label}</span>}
        <span className="font-normal tabular-nums text-muted-foreground">
          ({remaining} restant{feminine ? 'e' : ''}
          {remaining > 1 ? 's' : ''})
        </span>
      </Button>
    </div>
  );
}
