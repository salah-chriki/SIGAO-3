import * as React from 'react';
import { cn } from '@/lib/utils';
import { formatAmount } from '@/lib/format-amount';

export interface AmountProps extends React.HTMLAttributes<HTMLSpanElement> {
  value: number | null | undefined;
  /** Currency suffix shown in muted text; pass null to hide it (e.g. when the column header already says MAD). */
  currency?: string | null;
}

/**
 * A money amount: 2 decimals, French grouping, fixed-width digits, never wrapped. In a table, put it in a
 * <TableCell numeric> so the column is right-aligned.
 */
export function Amount({ value, currency = 'MAD', className, ...props }: AmountProps) {
  const text = formatAmount(value);
  return (
    <span className={cn('whitespace-nowrap tabular-nums', className)} {...props}>
      {text}
      {currency && text !== '—' && <span className="text-muted-foreground"> {currency}</span>}
    </span>
  );
}
