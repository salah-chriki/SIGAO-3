import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  /** Sentence case: « Aucun résultat », not « Aucun Résultat ». */
  title: string;
  description?: React.ReactNode;
  icon?: LucideIcon;
  /** An optional next step (button or link). */
  action?: React.ReactNode;
  /** compact: inside a table or a small card (less padding, no frame). */
  compact?: boolean;
  className?: string;
}

/**
 * The one "nothing here" pattern: muted icon, title, one sentence, optional action, inside a dashed frame.
 * Replaces the six variants found in the audit (dashboard, inbox, kanban, lists, timeline, documents).
 */
export function EmptyState({ title, description, icon: Icon = Inbox, action, compact, className }: EmptyStateProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center gap-2 text-center',
        compact ? 'px-4 py-8' : 'rounded-md border border-dashed px-6 py-12',
        className
      )}
    >
      <Icon className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="text-base font-medium text-foreground">{title}</p>
      {description && <p className="max-w-prose text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
