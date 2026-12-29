import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

/*
 * States (see Storybook › UI › Button):
 * - hover: one step darker (-hover token) or a grey surface; never a shadow
 * - focus-visible: 2 px ring + 2 px offset, keyboard only
 * - active: pressed, slightly darker
 * - disabled: grey surface and grey text — not a faded copy of the variant, so a disabled destructive button
 *   doesn't read as a soft pink one
 * - loading: keeps its colour, label (accessible name) and width, spinner first, aria-busy, not clickable. The spinner
 *   takes the leading icon's place; a button without one gives the spinner's 24 px from its side padding
 */
const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors',
    'ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
    'active:brightness-95',
    // disabled but not loading (a loading button keeps its colour)
    '[&:disabled:not([aria-busy=true])]:cursor-not-allowed [&:disabled:not([aria-busy=true])]:border-border [&:disabled:not([aria-busy=true])]:bg-muted [&:disabled:not([aria-busy=true])]:text-muted-foreground [&:disabled:not([aria-busy=true])]:brightness-100',
    'aria-busy:cursor-progress',
    '[&>svg]:pointer-events-none [&>svg]:size-4 [&>svg]:shrink-0',
  ].join(' '),
  {
    variants: {
      variant: {
        // a transparent border: as wide as the outline variant, so a filter that switches between the two never moves
        default:
          'border border-transparent bg-primary text-primary-foreground hover:bg-primary-hover [&:disabled:not([aria-busy=true])]:!border-transparent',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive-hover',
        success: 'bg-success text-success-foreground hover:bg-success-hover',
        warning: 'bg-warning text-warning-foreground hover:bg-warning-hover',
        outline: 'border border-input bg-card text-foreground hover:bg-muted',
        secondary:
          'border border-transparent [&:disabled:not([aria-busy=true])]:!border-transparent bg-secondary text-secondary-foreground hover:bg-border',
        /** @deprecated same as secondary; kept so existing call sites compile */
        accent: 'bg-secondary text-secondary-foreground hover:bg-border',
        ghost: 'text-foreground hover:bg-muted [&:disabled]:!bg-transparent',
        link: 'text-primary-text underline-offset-4 hover:underline [&:disabled]:!bg-transparent',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-8 px-3',
        lg: 'h-11 px-6',
        icon: 'size-10',
        'icon-sm': 'size-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

// Half of the spinner (16 px) and its gap (8 px) off each side
const LOADING_PADDING = {
  default: '[&:not(:has(>svg:not([data-spinner])))]:px-1',
  sm: '[&:not(:has(>svg:not([data-spinner])))]:px-0',
  lg: '[&:not(:has(>svg:not([data-spinner])))]:px-3',
  icon: '',
  'icon-sm': '',
} as const;

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';

    return (
      <Comp
        className={cn(
          buttonVariants({ variant, size, className }),
          loading && !asChild && ['[&>svg:not([data-spinner])]:hidden', LOADING_PADDING[size ?? 'default']]
        )}
        ref={ref}
        {...props}
        // A plain button by default: an HTML button without a type submits its form, so the "Retirer" of a file
        // or a "+ Ajouter un lot" inside a form used to send it. Submit buttons say type="submit".
        type={asChild ? props.type : (props.type ?? 'button')}
        // loading also blocks clicks; it keeps the variant's colour (the disabled style skips aria-busy)
        disabled={loading || disabled}
        aria-busy={loading || undefined}
      >
        {/* Keep the label while loading so the button keeps its accessible name (WCAG 4.1.2).
            Slot (asChild) takes a single child, so no spinner is added there. */}
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Loader2 data-spinner className="animate-spin" aria-hidden="true" />}
            {children}
          </>
        )}
      </Comp>
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
