'use client';

import * as React from 'react';
import { format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { useFormDraft } from '@/hooks/use-form-draft';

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
  /** `destructive` for returns, rejections and reservations. */
  tone?: 'default' | 'destructive';
  /** Show a comment box. `required: true` for returns, rejections and reservations. */
  comment?: { label?: string; hint?: string; placeholder?: string; required?: boolean };
  /** Show a date the user can type or pick. */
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

const toInputDate = (d?: Date) => (d ? format(d, 'yyyy-MM-dd') : '');
const fromInputDate = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : undefined;
};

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
  const [dateValue, setDateValue] = React.useState(toInputDate(date?.defaultValue ?? new Date()));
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
      setDateValue(toInputDate(date?.defaultValue ?? new Date()));
      setErrors({});
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const validate = () => {
    const next: { comment?: string; date?: string } = {};
    if (comment?.required && !commentValue.trim()) {
      next.comment = 'Un commentaire est obligatoire pour cette décision.';
    }
    if (date) {
      const parsed = fromInputDate(dateValue);
      if (!parsed) next.date = 'Saisissez une date valide (jj/mm/aaaa).';
      else if (date.min && parsed < new Date(date.min.getFullYear(), date.min.getMonth(), date.min.getDate()))
        next.date = `La date ne peut pas être antérieure au ${format(date.min, 'dd/MM/yyyy')}.`;
      else if (date.max && parsed > date.max)
        next.date = `La date ne peut pas dépasser le ${format(date.max, 'dd/MM/yyyy')}.`;
    }
    return next;
  };

  const handleConfirm = async () => {
    const next = validate();
    setErrors(next);
    if (next.comment) return commentRef.current?.focus();
    if (next.date) return dateRef.current?.focus();
    setSubmitting(true);
    try {
      const recorded = await onConfirm({ comment: commentValue.trim(), date: date ? fromInputDate(dateValue) : undefined });
      if (recorded !== false) {
        commentDraft.clear();
        setRestoredAt(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={next => !submitting && onOpenChange(next)}>
      {/* Without a description, tell Radix there is none rather than leave a dangling aria-describedby */}
      <DialogContent {...(description ? {} : { 'aria-describedby': undefined })}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <form
          noValidate
          className="space-y-4"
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
              hint={
                restoredAt
                  ? `${comment.hint ? `${comment.hint} ` : ''}Commentaire repris de votre brouillon du ${format(new Date(restoredAt), "dd/MM 'à' HH:mm")}.`
                  : comment.hint
              }
              required={comment.required}
              error={errors.comment}
            >
              <Textarea
                ref={commentRef}
                value={commentValue}
                placeholder={comment.placeholder}
                onChange={e => setCommentValue(e.target.value)}
                disabled={submitting}
                rows={4}
              />
            </FormField>
          )}
          {date && (
            <FormField
              id={`${baseId}-date`}
              label={date.label ?? "Date de l’action"}
              hint="Saisissez la date ou choisissez-la dans le calendrier."
              required
              error={errors.date}
            >
              <Input
                ref={dateRef}
                type="date"
                value={dateValue}
                min={date.min ? toInputDate(date.min) : undefined}
                max={date.max ? toInputDate(date.max) : undefined}
                onChange={e => setDateValue(e.target.value)}
                disabled={submitting}
              />
            </FormField>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Annuler
            </Button>
            <Button type="submit" variant={tone === 'destructive' ? 'destructive' : 'default'} loading={submitting}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
