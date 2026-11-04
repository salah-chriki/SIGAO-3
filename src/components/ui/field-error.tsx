import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Id of the error message for a field; pass it to the field's aria-describedby. */
export const fieldErrorId = (fieldId: string) => `${fieldId}-error`;

/**
 * Error text shown under a form field (WCAG 3.3.1). Pair it with `aria-invalid` and
 * `aria-describedby={fieldErrorId(id)}` on the field so screen readers read the message with the field.
 */
export function FieldError({ fieldId, message, className }: { fieldId: string; message?: string; className?: string }) {
  if (!message) return null;
  return (
    <p id={fieldErrorId(fieldId)} className={cn('flex items-center gap-1.5 text-sm text-destructive', className)}>
      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

/** Red border for a field marked aria-invalid; add to the field's className. */
export const invalidFieldClass =
  'aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-destructive';
