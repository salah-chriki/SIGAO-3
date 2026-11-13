'use client';

import * as React from 'react';
import { startOfDay } from 'date-fns';
import type { ButtonProps } from '@/components/ui/button';
import { DecisionDialog, type DecisionDialogProps } from '@/components/ui/decision-dialog';

interface ActionDialogWithDateProps {
  /** The button that opens the dialog. Its own onClick (if any) still runs. */
  triggerButton: React.ReactElement<{ onClick?: React.MouseEventHandler }>;
  title: string;
  description?: React.ReactNode;
  /**
   * Records the decision. The dialog stays open with a spinner until it settles, and closes only when it was
   * recorded: resolve to `false` (or throw) when it wasn't, so the user keeps what they typed.
   */
  onConfirm: (date: Date, comment: string) => unknown;
  /** The dossier's latest action: the date can't be earlier (nor later than today), as the server requires. */
  lastActionDate: Date;
  /** Kept for callers; the dialog shows its own spinner while `onConfirm` runs. */
  isLoading?: boolean;
  /** Repeats the action ("Approuver le marché"), never "Confirmer" alone. */
  confirmButtonText: string;
  confirmButtonVariant?: ButtonProps['variant'];
  /** Told when the dialog opens or closes (to reset an error the caller shows in `children`). */
  onOpenChange?: (open: boolean) => void;
  /** A comment field in the dialog (`required` for returns, reservations and rejections). */
  comment?: DecisionDialogProps['comment'];
  /** Keeps the comment as a local draft under this id until the decision is recorded. */
  draftId?: string;
  /** Extra content above the fields. */
  children?: React.ReactNode;
}

/**
 * A workflow decision with its action date, opened by `triggerButton`. Built on DecisionDialog: typed or picked
 * date, comment kept as a draft, errors on the field, and the dialog stays open until the decision is saved.
 */
export function ActionDialogWithDate({
  triggerButton,
  title,
  description,
  onConfirm,
  lastActionDate,
  confirmButtonText,
  confirmButtonVariant = 'default',
  comment,
  draftId,
  children,
  onOpenChange,
}: ActionDialogWithDateProps) {
  const [open, setOpenState] = React.useState(false);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const today = new Date();
  const min = lastActionDate < today ? startOfDay(lastActionDate) : startOfDay(today);

  const trigger = React.cloneElement(triggerButton, {
    onClick: (event: React.MouseEvent) => {
      triggerButton.props.onClick?.(event);
      if (!event.defaultPrevented) setOpen(true);
    },
  });

  return (
    <>
      {trigger}
      <DecisionDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={confirmButtonText}
        tone={
          confirmButtonVariant === 'destructive' || confirmButtonVariant === 'success' ? confirmButtonVariant : 'default'
        }
        comment={comment}
        draftId={draftId}
        date={{ min, max: today }}
        onConfirm={async ({ date, comment: text }) => {
          let recorded: unknown;
          try {
            recorded = await onConfirm(date ?? today, text);
          } catch {
            recorded = false;
          }
          if (recorded === false) return false;
          setOpen(false);
        }}
      >
        {children}
      </DecisionDialog>
    </>
  );
}
