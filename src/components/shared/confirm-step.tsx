'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/**
 * A confirmation inside the dialog that asks for it, instead of a second dialog over it: the window switches from its
 * form to a summary (ConfirmStep) and back.
 *
 * `triggerProps` go on the form's button that opens the summary: it takes the focus again on « Retour ». `contentProps`
 * go on DialogContent: at the summary, Escape goes back one step and a click outside does nothing, so neither loses what
 * was typed. `reset` when the dialog closes.
 */
export function useConfirmStep() {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  // back from the summary: the form is drawn again, and its button takes the focus it had
  const [returned, setReturned] = useState(false);

  const back = () => {
    if (pending) return;
    setReturned(true);
    setConfirming(false);
  };

  return {
    confirming,
    /** The confirmed action is running: the dialog must not close */
    pending,
    setPending,
    /** On the form's button that opens the summary */
    triggerProps: { onClick: () => setConfirming(true), autoFocus: returned },
    back,
    reset: () => {
      setReturned(false);
      setConfirming(false);
    },
    contentProps: {
      onEscapeKeyDown: (event: KeyboardEvent) => {
        if (!confirming) return;
        event.preventDefault();
        back();
      },
      onInteractOutside: (event: Event) => {
        if (confirming) event.preventDefault();
      },
    },
  };
}

interface ConfirmStepProps {
  step: Pick<ReturnType<typeof useConfirmStep>, 'pending' | 'setPending' | 'back'>;
  /** The action as a question: « Désigner cette commission ? » */
  title: string;
  /** What it leads to */
  description: ReactNode;
  /** What is about to be recorded or deleted */
  children: ReactNode;
  variant?: ButtonProps['variant'];
  /** Closes the dialog itself when it succeeds; when it fails, the summary stays for another try */
  onConfirm: () => Promise<unknown>;
}

export function ConfirmStep({ step, title, description, children, variant, onConfirm }: ConfirmStepProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The form's button is gone: the summary is read from its title
  useEffect(() => titleRef.current?.focus(), []);

  const confirm = async () => {
    step.setPending(true);
    try {
      await onConfirm();
    } finally {
      step.setPending(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle ref={titleRef} tabIndex={-1} className="break-words focus:outline-none">
          {title}
        </DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="max-h-96 overflow-y-auto rounded-md border bg-muted-subtle p-4 text-sm">{children}</div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={step.back} disabled={step.pending}>
          Retour
        </Button>
        <Button type="button" variant={variant} onClick={() => void confirm()} loading={step.pending}>
          Confirmer
        </Button>
      </DialogFooter>
    </>
  );
}
