import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

/**
 * A small label. Every tone is a tint with dark text (≥ 4.5:1) and the same size as StatusBadge, so a badge reads
 * the same in a table, a card or a header. For a workflow status prefer StatusBadge / StageBadge, which add the icon
 * (colour is never the only cue, WCAG 1.4.1). Not interactive: no focus ring.
 */
const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-sm border px-2 py-0.5 text-sm font-medium',
  {
    variants: {
      variant: {
        default: 'border-primary-border bg-primary-subtle text-primary-text',
        secondary: 'border-border bg-muted text-foreground',
        destructive: 'border-destructive-border bg-destructive-subtle text-destructive',
        warning: 'border-warning-border bg-warning-subtle text-warning-text',
        success: 'border-success-border bg-success-subtle text-success',
        /** @deprecated same as secondary */
        accent: 'border-border bg-muted text-foreground',
        outline: 'border-border bg-card text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
