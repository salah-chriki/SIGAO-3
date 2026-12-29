import * as React from 'react';

import { cn } from '@/lib/utils';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * A card that is itself a link or button: raised (shadow-sm) and its border darkens on hover. In-page cards stay
   * flat — a 1 px border and no shadow — so elevation only ever means "you can click this".
   */
  interactive?: boolean;
}

const Card = React.forwardRef<HTMLDivElement, CardProps>(({ className, interactive, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      // min-w-0: a card inside a flex/grid row never grows past the screen because of a long word or title
      'min-w-0 rounded-lg border bg-card text-card-foreground',
      interactive && 'shadow-sm transition-colors hover:border-input',
      className
    )}
    {...props}
  />
));
Card.displayName = 'Card';

/** The title block: 12 px above the content it introduces (8 px on phones), a full inset when it is alone. */
const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('flex min-w-0 flex-col gap-1 p-4 pb-2 last:pb-4 sm:p-6 sm:pb-3 sm:last:pb-6', className)}
      {...props}
    />
  )
);
CardHeader.displayName = 'CardHeader';

/**
 * 18 px, wraps instead of being cut: a long French title stays readable and its accents are never clipped
 * (no `truncate`, no `leading-none`). Pass `line-clamp-2` when a card in a grid must keep a fixed height.
 */
const CardTitle = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3 ref={ref} className={cn('min-w-0 break-words text-lg font-semibold', className)} {...props} />
  )
);
CardTitle.displayName = 'CardTitle';

const CardDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
  )
);
CardDescription.displayName = 'CardDescription';

/**
 * 16 px inset on phones, 24 px from sm, on every side. Under a CardHeader the top padding is dropped (the header
 * already gives it); as the card's first child it keeps it, so a card without a header needs no `pt-*` override.
 */
const CARD_BODY = 'p-4 pt-0 first:pt-4 sm:p-6 sm:pt-0 sm:first:pt-6';

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} className={cn(CARD_BODY, className)} {...props} />
);
CardContent.displayName = 'CardContent';

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-wrap items-center gap-2', CARD_BODY, className)} {...props} />
  )
);
CardFooter.displayName = 'CardFooter';

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent };
