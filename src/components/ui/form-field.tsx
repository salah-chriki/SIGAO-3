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
    const child = children as React.ReactElement<{
      className?: string;
      'aria-describedby'?: string;
      'aria-invalid'?: boolean | 'true' | 'false';
      'aria-required'?: boolean;
    }>;
    const childInvalid = child.props['aria-invalid'];
    control = React.cloneElement(child, {
      ...controlProps,
      // a control can also be invalid for a reason of its own (a reference already taken): keep it
      'aria-invalid': controlProps['aria-invalid'] || childInvalid === true || childInvalid === 'true',
      'aria-required': required || undefined,
      className: cn(invalidFieldClass, child.props.className),
      'aria-describedby':
        [child.props['aria-describedby'], controlProps['aria-describedby']].filter(Boolean).join(' ') || undefined,
    });
  }

  return (
    <div className={cn('space-y-2', className)}>
      {/* block: an inline label sits in a 24 px line box (16 px parent strut), 4 px lower than a fieldset legend */}
      <Label htmlFor={fieldId} className="block">
        {label}
        {required && <RequiredMark />}
      </Label>
      {control}
      {/* hint under the control, so fields side by side in a grid keep their inputs on one line */}
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError fieldId={fieldId} message={error} />
    </div>
  );
}

/** The red "*" of a required field, read as "(obligatoire)" by screen readers (a bare "*" is read "étoile"). */
export function RequiredMark() {
  return (
    <>
      <span aria-hidden="true" className="ml-0.5 text-destructive">
        *
      </span>
      <span className="sr-only"> (obligatoire)</span>
    </>
  );
}

/**
 * A group of related controls (checkboxes, radios, a lot's fields) under one visible caption: a real
 * fieldset/legend, so screen readers announce the group with each control (a <Label> with no control is not).
 */
export function FormFieldset({
  legend,
  hint,
  error,
  required,
  id,
  className,
  children,
}: {
  legend: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  required?: boolean;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const generatedId = React.useId();
  const groupId = id ?? `group-${generatedId.replace(/:/g, '')}`;
  const describedBy = [hint ? `${groupId}-hint` : null, error ? fieldErrorId(groupId) : null].filter(Boolean).join(' ');
  return (
    <fieldset
      id={groupId}
      tabIndex={error ? -1 : undefined}
      aria-describedby={describedBy || undefined}
      className={cn('min-w-0 space-y-2 focus:outline-none', className)}
    >
      <legend className="text-sm font-medium">
        {legend}
        {required && <RequiredMark />}
      </legend>
      {children}
      {hint && (
        <p id={`${groupId}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError fieldId={groupId} message={error} />
    </fieldset>
  );
}
