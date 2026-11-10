'use client';

import * as React from 'react';
import { format } from 'date-fns';
import { Input } from '@/components/ui/input';

/** A Date as the value of an <input type="date"> ("2026-11-10"), from its local calendar day. */
export const toInputDate = (d?: Date | null) => (d && !Number.isNaN(d.getTime()) ? format(d, 'yyyy-MM-dd') : '');

/** The value of an <input type="date"> as a Date at local midnight, or undefined when empty or incomplete. */
export function fromInputDate(value: string): Date | undefined {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return undefined;
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export type DateFieldProps = Omit<React.ComponentProps<'input'>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & {
  value: Date | undefined | null;
  onChange: (date: Date | undefined) => void;
  /** Earliest / latest day the user may choose (the time of day is ignored). */
  min?: Date;
  max?: Date;
};

/**
 * The date field of every form: a native date input, so the date can be typed (jj/mm/aaaa) or picked in the
 * browser's calendar, works with the keyboard and screen readers, and looks like every other field. It replaces
 * the button + popover calendars, which could not be typed into and were not labelled.
 */
export const DateField = React.forwardRef<HTMLInputElement, DateFieldProps>(
  ({ value, onChange, min, max, ...props }, ref) => (
    <Input
      ref={ref}
      type="date"
      value={toInputDate(value)}
      min={min ? toInputDate(min) : undefined}
      max={max ? toInputDate(max) : undefined}
      onChange={e => onChange(fromInputDate(e.target.value))}
      {...props}
    />
  )
);
DateField.displayName = 'DateField';

const startOfDayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * The error for a date field, or undefined: missing (when required), or outside [min, max] by calendar day.
 * Same wording as DecisionDialog.
 */
export function dateFieldError(
  value: Date | undefined | null,
  { required = true, min, max, label = 'la date' }: { required?: boolean; min?: Date; max?: Date; label?: string } = {}
): string | undefined {
  if (!value) return required ? `Saisissez ${label} (jj/mm/aaaa).` : undefined;
  const day = startOfDayOf(value);
  if (min && day < startOfDayOf(min)) return `La date ne peut pas être antérieure au ${format(min, 'dd/MM/yyyy')}.`;
  if (max && day > startOfDayOf(max)) return `La date ne peut pas dépasser le ${format(max, 'dd/MM/yyyy')}.`;
  return undefined;
}
