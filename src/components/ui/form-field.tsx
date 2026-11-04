'use client';

import * as React from 'react';
import { Label } from '@/components/ui/label';
import { FieldError, fieldErrorId, invalidFieldClass } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';

/** Props FormField hands to its control. Spread them on the input, select trigger, textarea or button. */
export interface FormFieldControlProps {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby'?: string;
  className: string;
}

export interface FormFieldProps {
  /** Visible label. Always required: placeholders are not labels (WCAG 3.3.2). */
  label: React.ReactNode;
  /** Help text under the label, read by screen readers with the field. */
  hint?: React.ReactNode;
  /** Error message. When set the field is marked invalid and the message is read with it (WCAG 3.3.1). */
  error?: string;
  /** Adds a visible "*" and "(obligatoire)" for screen readers to the label. */
  required?: boolean;
  /** Field id; generated when omitted. Use a stable id when an error summary links to the field. */
  id?: string;
  className?: string;
  /**
   * The control. Either one element (FormField adds id, aria-invalid, aria-describedby and the error border to
   * it) or a function that receives those props, for controls whose focusable part is nested (Select, date picker).
   */
  children: React.ReactElement | ((control: FormFieldControlProps) => React.ReactNode);
}

/**
 * Label, hint, control and error wired together once, so every form gets the same accessible markup:
 * `<label for>`, `aria-describedby` pointing at the hint and the error, `aria-invalid`, and a red border.
 */
export function FormField({ label, hint, error, required, id, className, children }: FormFieldProps) {
  const generatedId = React.useId();
  const fieldId = id ?? `field-${generatedId.replace(/:/g, '')}`;
  const hintId = `${fieldId}-hint`;
  const describedBy = [hint ? hintId : null, error ? fieldErrorId(fieldId) : null].filter(Boolean).join(' ');

  const controlProps: FormFieldControlProps = {
    id: fieldId,
    'aria-invalid': !!error,
    'aria-describedby': describedBy || undefined,
    className: invalidFieldClass,
  };

  let control: React.ReactNode;
  if (typeof children === 'function') {
    control = children(controlProps);
  } else {
    const child = children as React.ReactElement<{ className?: string; 'aria-describedby'?: string }>;
    control = React.cloneElement(child, {
      ...controlProps,
      className: cn(invalidFieldClass, child.props.className),
      'aria-describedby':
        [child.props['aria-describedby'], controlProps['aria-describedby']].filter(Boolean).join(' ') || undefined,
    });
  }

  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor={fieldId}>
        {label}
        {required && (
          <>
            <span aria-hidden="true" className="ml-0.5 text-destructive">
              *
            </span>
            <span className="sr-only"> (obligatoire)</span>
          </>
        )}
      </Label>
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {control}
      <FieldError fieldId={fieldId} message={error} />
    </div>
  );
}
