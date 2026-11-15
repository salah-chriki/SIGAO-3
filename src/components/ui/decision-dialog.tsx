'use client';

import * as React from 'react';
import { format, isSameDay, startOfDay } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { DateField, dateFieldError } from '@/components/ui/date-field';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { useFormDraft } from '@/hooks/use-form-draft';
import { cn } from '@/lib/utils';

export interface DecisionResult {
  comment: string;
  /** The date the user confirmed, at local midnight. Undefined when the dialog has no date field. */
  date?: Date;
}

export interface DecisionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A question naming the action: "Retourner le DAO au ST ?" */
  title: string;
  /** What happens next and who is notified. */
  description?: React.ReactNode;
  /** Repeats the action ("Retourner au ST"), never "OK" or "Confirmer" alone. */
  confirmLabel: string;
  /** `destructive` for returns, rejections and reservations; `success` for a final approval. */
  tone?: 'default' | 'destructive' | 'success';
  /** Show a comment box. `required: true` for returns, rejections and reservations. */
  comment?: {
    label?: string;
    hint?: string;
    placeholder?: string;
    required?: boolean;
    /** Minimum length once trimmed (a justification): checked on the field, with a live count under it. */
    minLength?: number;
  };
  /** Show a date the user can type or pick. Its hint states the allowed days. */
  date?: { label?: string; defaultValue?: Date; min?: Date; max?: Date };
  /**
   * Called with the comment and date. The dialog stays open, showing a spinner, until the promise settles.
   * Return (or resolve to) `false` when the decision was not recorded: the comment draft is then kept.
   */
  onConfirm: (result: DecisionResult) => void | boolean | Promise<void | boolean>;
  /** Extra content above the fields (a summary of the dossier, an SB reservation to acknowledge…). */
  children?: React.ReactNode;
  /**
   * Keep the comment as a local draft under this id (e.g. `return-st:${projectId}`), so a long comment survives a
   * closed dialog, a reload or an expired session; it is put back the next time the dialog opens.
   */
  draftId?: string;
}

/** "Entre le 03/11/2026 et aujourd’hui.": the allowed days, so nobody has to find them out from an error. */
export function dateRangeHint(min?: Date, max?: Date): string {
  const today = new Date();
  const day = (d: Date) => (isSameDay(d, today) ? 'aujourd’hui' : `le ${format(d, 'dd/MM/yyyy')}`);
  if (min && max && isSameDay(min, max))
    return isSameDay(max, today) ? 'Aujourd’hui uniquement.' : `Le ${format(max, 'dd/MM/yyyy')} uniquement.`;
  if (min && max) return `Entre ${day(min)} et ${day(max)}.`;
  if (max) return `Au plus tard ${day(max)}.`;
  if (min) return isSameDay(min, today) ? 'À partir d’aujourd’hui.' : `À partir du ${format(min, 'dd/MM/yyyy')}.`;
  return 'Saisissez la date (jj/mm/aaaa) ou choisissez-la dans le calendrier.';
}

/**
 * The one dialog for workflow decisions (valider, retourner, émettre une réserve, rejeter…), so every decision
 * asks the same way: what will happen, a comment when it is required, the action date, and a confirm button
 * that names the action. Errors appear on the field and focus moves to it (WCAG 3.3.1).
 */
export function DecisionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  tone = 'default',
  comment,
  date,
  onConfirm,
  children,
  draftId,
}: DecisionDialogProps) {
  const [commentValue, setCommentValue] = React.useState('');
  const [restoredAt, setRestoredAt] = React.useState<number | null>(null);
  const commentDraft = useFormDraft({
    formId: `decision:${draftId ?? 'none'}`,
    value: commentValue,
    enabled: open && !!draftId && !!comment,
    isEmpty: v => !v.trim(),
  });
  // A single comment: put the draft back straight away and say so, rather than asking
  React.useEffect(() => {
    if (!commentDraft.pending) return;
    const savedAt = commentDraft.pending.savedAt;
    const value = commentDraft.restore();
    if (value) {
      setCommentValue(value);
      setRestoredAt(savedAt);
    }
  }, [commentDraft]);
  const [dateValue, setDateValue] = React.useState<Date | undefined>(date?.defaultValue ?? new Date());
  const [errors, setErrors] = React.useState<{ comment?: string; date?: string }>({});
  const [submitting, setSubmitting] = React.useState(false);
  const commentRef = React.useRef<HTMLTextAreaElement>(null);
  const dateRef = React.useRef<HTMLInputElement>(null);
  const baseId = React.useId().replace(/:/g, '');

  // Start clean every time the dialog opens
  React.useEffect(() => {
    if (open) {
      setCommentValue('');
      setRestoredAt(null);
      setDateValue(date?.defaultValue ?? new Date());
      setErrors({});
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const commentLength = commentValue.trim().length;

  const validate = () => {
    const next: { comment?: string; date?: string } = {};
    if (comment?.required && !commentLength) {
      next.comment = 'Un commentaire est obligatoire pour cette décision.';
    } else if (comment?.minLength && commentLength && commentLength < comment.minLength) {
      next.comment = `Le commentaire doit compter au moins ${comment.minLength} caractères (${commentLength} actuellement).`;
    }
    if (date) {
      const dateError = dateFieldError(dateValue, { min: date.min, max: date.max, label: 'une date valide' });
      if (dateError) next.date = dateError;
    }
    return next;
  };

  const handleConfirm = async () => {
    if (submitting) return;
    const next = validate();
    setErrors(next);
    if (next.comment) return commentRef.current?.focus();
    if (next.date) return dateRef.current?.focus();
    setSubmitting(true);
    try {
      const recorded = await onConfirm({
        comment: commentValue.trim(),
        // the calendar day only, at local midnight, whether it was typed or left at today
        date: date && dateValue ? startOfDay(dateValue) : undefined,
      });
      if (recorded !== false) {
        commentDraft.clear();
        setRestoredAt(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const commentHint = [
    comment?.hint,
    restoredAt ? `Commentaire repris de votre brouillon du ${format(new Date(restoredAt), "dd/MM 'à' HH:mm")}.` : null,
  ]
    .filter(Boolean)
    .join(' ');

  // Opened from state, not from a Radix trigger: Radix would send the focus back to a trigger it does not have, and the
  // keyboard user would land on the page top. Remember what had the focus when the dialog opened (layout effect: before
  // the dialog moves the focus into itself) and give it back on close (WCAG 2.4.3).
  const opener = React.useRef<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (open && typeof document !== 'undefined') opener.current = document.activeElement as HTMLElement | null;
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={next => !submitting && onOpenChange(next)}>
      {/* Without a description, tell Radix there is none rather than leave a dangling aria-describedby */}
      <DialogContent
        {...(description ? {} : { 'aria-describedby': undefined })}
        onCloseAutoFocus={event => {
          const target = opener.current;
          if (target && target !== document.body && document.contains(target)) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <form
          noValidate
          className="space-y-4"
          aria-busy={submitting || undefined}
          onSubmit={e => {
            e.preventDefault();
            void handleConfirm();
          }}
        >
          {children}
          {comment && (
            <FormField
              id={`${baseId}-comment`}
              label={comment.label ?? 'Commentaire'}
              hint={commentHint || undefined}
              required={comment.required}
              error={errors.comment}
            >
              {control => (
                <div className="space-y-1">
                  <Textarea
                    ref={commentRef}
                    {...control}
                    aria-required={comment.required || undefined}
                    value={commentValue}
                    placeholder={comment.placeholder}
                    onChange={e => {
                      setCommentValue(e.target.value);
                      if (errors.comment) setErrors(prev => ({ ...prev, comment: undefined }));
                    }}
                    onKeyDown={e => {
                      // Ctrl/⌘ + Entrée confirms from the comment box
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                    readOnly={submitting}
                    rows={4}
                    className={cn(control.className, 'resize-y')}
                  />
                  {comment.minLength ? (
                    <p
                      className={cn(
                        'text-right text-xs tabular-nums',
                        commentLength >= comment.minLength ? 'text-success' : 'text-muted-foreground'
                      )}
                    >
                      {commentLength} / {comment.minLength} caractères minimum
                    </p>
                  ) : null}
                </div>
              )}
            </FormField>
          )}
          {date && (
            <FormField
              id={`${baseId}-date`}
              label={date.label ?? 'Date de l’action'}
              hint={dateRangeHint(date.min, date.max)}
              required
              error={errors.date}
            >
              <DateField
                ref={dateRef}
                value={dateValue}
                min={date.min}
                max={date.max}
                onChange={d => {
                  setDateValue(d);
                  if (errors.date) setErrors(prev => ({ ...prev, date: undefined }));
                }}
                readOnly={submitting}
                className="sm:max-w-56"
              />
            </FormField>
          )}

          {/* Sticky: on a phone, or below a long context, the buttons stay in reach while the dialog scrolls */}
          <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 bg-card px-6 pb-6 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Annuler
            </Button>
            <Button type="submit" variant={tone} loading={submitting}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
