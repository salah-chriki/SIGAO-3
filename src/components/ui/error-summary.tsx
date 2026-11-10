'use client';

import * as React from 'react';
import { AlertCircle } from 'lucide-react';

/**
 * "N champs à corriger" above a form, each message a link that moves focus to its field (WCAG 3.3.1). Render it
 * after a failed submit and focus it (`focusErrorSummary`); entries are `[fieldId, message]` in screen order.
 */
export const ErrorSummary = React.forwardRef<HTMLDivElement, { errors: Record<string, string>; className?: string }>(
  ({ errors, className }, ref) => {
    const entries = Object.entries(errors);
    const titleId = React.useId().replace(/:/g, '') + '-title';
    if (entries.length === 0) return null;
    return (
      <div
        ref={ref}
        tabIndex={-1}
        role="alert"
        aria-labelledby={titleId}
        className={
          'rounded-md border-2 border-destructive bg-destructive-subtle p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ' +
          (className ?? '')
        }
      >
        <h2 id={titleId} className="flex items-center gap-2 font-semibold text-destructive">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
          {entries.length === 1
            ? '1 champ à corriger avant de continuer'
            : `${entries.length} champs à corriger avant de continuer`}
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-9 text-sm">
          {entries.map(([id, message]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                onClick={event => {
                  event.preventDefault();
                  focusField(id);
                }}
                className="text-destructive underline underline-offset-2"
              >
                {message}
              </a>
            </li>
          ))}
        </ul>
      </div>
    );
  }
);
ErrorSummary.displayName = 'ErrorSummary';

/** Moves focus to a field by id and scrolls it into the middle of the screen. */
export function focusField(id: string) {
  const field = document.getElementById(id);
  field?.focus();
  field?.scrollIntoView({ block: 'center' });
}

/** Focus the summary once it has rendered (call right after the state update that shows it). */
export function focusErrorSummary(ref: React.RefObject<HTMLElement | null>) {
  requestAnimationFrame(() => ref.current?.focus());
}
