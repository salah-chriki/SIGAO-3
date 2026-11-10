'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A section of the "Dossier" tab (Lots, Marchés…): a heading that says what is inside even when folded
 * ("3 lots · 34 500 002,25 MAD"), and the whole heading row opens and closes it, not a 24 px chevron.
 */
export function DossierSection({
  title,
  meta,
  defaultOpen = true,
  children,
}: {
  title: string;
  meta?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();
  return (
    <section className="space-y-3">
      <h3 className="text-base font-semibold">
        <button
          type="button"
          className="flex w-full items-center gap-3 rounded-md py-1 text-left hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen(v => !v)}
        >
          <ChevronDown
            className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', !open && '-rotate-90')}
            aria-hidden="true"
          />
          <span>{title}</span>
          {meta && <span className="ml-auto text-sm font-normal text-muted-foreground">{meta}</span>}
        </button>
      </h3>
      <div id={contentId} hidden={!open} className="space-y-3">
        {children}
      </div>
    </section>
  );
}
