'use client';

import * as React from 'react';
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';

import { cn } from '@/lib/utils';
import {
  dialogDescription,
  dialogFooter,
  dialogHeader,
  dialogOverlay,
  dialogSurface,
  dialogTitle,
} from './dialog-styles';
import { buttonVariants } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

/**
 * Shared by the dialog and its confirm button: while an async confirm runs, the dialog can't be closed (Escape,
 * overlay, Annuler) and the confirm button shows a spinner; it closes once the work is done.
 */
const AlertDialogPendingContext = React.createContext<{
  pending: boolean;
  setPending: (pending: boolean) => void;
  close: () => void;
} | null>(null);

/**
 * Root. Works controlled (`open` + `onOpenChange`) or with a trigger, like Radix, and adds the pending state
 * used by `AlertDialogAction`.
 */
function AlertDialog({
  open: openProp,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Root>) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen ?? false);
  const open = openProp ?? uncontrolledOpen;
  const [pending, setPendingState] = React.useState(false);
  const pendingRef = React.useRef(false);
  const onOpenChangeRef = React.useRef(onOpenChange);
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });
  const controlled = openProp !== undefined;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!next && pendingRef.current) return; // never close in the middle of the work
      if (!controlled) setUncontrolledOpen(next);
      onOpenChangeRef.current?.(next);
    },
    [controlled]
  );
  const setPending = React.useCallback((next: boolean) => {
    pendingRef.current = next;
    setPendingState(next);
  }, []);
  // A dialog closed from outside (the page re-rendered without it) must not stay locked
  if (!open && pending) setPendingState(false);
  React.useEffect(() => {
    if (!open) pendingRef.current = false;
  }, [open]);

  const value = React.useMemo(
    () => ({ pending, setPending, close: () => setOpen(false) }),
    [pending, setPending, setOpen]
  );
  return (
    <AlertDialogPendingContext.Provider value={value}>
      <AlertDialogPrimitive.Root open={open} onOpenChange={setOpen} {...props} />
    </AlertDialogPendingContext.Provider>
  );
}
AlertDialog.displayName = 'AlertDialog';

const AlertDialogTrigger = AlertDialogPrimitive.Trigger;

const AlertDialogPortal = AlertDialogPrimitive.Portal;

const AlertDialogOverlay = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Overlay className={cn(dialogOverlay, className)} {...props} ref={ref} />
));
AlertDialogOverlay.displayName = AlertDialogPrimitive.Overlay.displayName;

const AlertDialogContent = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Content>
>(({ className, ...props }, ref) => (
  <AlertDialogPortal>
    <AlertDialogOverlay />
    <AlertDialogPrimitive.Content ref={ref} className={cn(dialogSurface, className)} {...props} />
  </AlertDialogPortal>
));
AlertDialogContent.displayName = AlertDialogPrimitive.Content.displayName;

const AlertDialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn(dialogHeader, 'pr-0', className)} {...props} />
);
AlertDialogHeader.displayName = 'AlertDialogHeader';

const AlertDialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn(dialogFooter, className)} {...props} />
);
AlertDialogFooter.displayName = 'AlertDialogFooter';

const AlertDialogTitle = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Title ref={ref} className={cn(dialogTitle, className)} {...props} />
));
AlertDialogTitle.displayName = AlertDialogPrimitive.Title.displayName;

const AlertDialogDescription = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Description ref={ref} className={cn(dialogDescription, className)} {...props} />
));
AlertDialogDescription.displayName = AlertDialogPrimitive.Description.displayName;

/**
 * Confirm button. Its label repeats the action ("Supprimer", "Désigner la commission"), never "OK" or "Confirmer"
 * alone. `variant="destructive"` when it deletes or rejects something, `warning` for a suspension or an override.
 *
 * When `onClick` returns a promise, the dialog stays open with a spinner (and can't be dismissed) until it settles,
 * then closes; resolve to `false`, or reject, to keep it open so the user can retry. A synchronous `onClick` closes
 * the dialog straight away, as before.
 */
const AlertDialogAction = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Action>,
  Omit<React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Action>, 'onClick'> & {
    variant?: 'default' | 'destructive' | 'success' | 'warning';
    onClick?: (event: React.MouseEvent<HTMLButtonElement>) => unknown;
  }
>(({ className, variant, onClick, disabled, children, ...props }, ref) => {
  const ctx = React.useContext(AlertDialogPendingContext);
  const pending = ctx?.pending ?? false;
  return (
    <AlertDialogPrimitive.Action
      ref={ref}
      className={cn(buttonVariants({ variant }), className)}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      onClick={event => {
        const result = onClick?.(event);
        if (!ctx || !result || typeof (result as Promise<unknown>).then !== 'function') return;
        // Radix closes the dialog unless the click is cancelled: keep it open until the work is done
        event.preventDefault();
        ctx.setPending(true);
        (result as Promise<unknown>).then(
          recorded => {
            ctx.setPending(false);
            if (recorded !== false) ctx.close();
          },
          () => ctx.setPending(false)
        );
      }}
      {...props}
    >
      {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
      {children}
    </AlertDialogPrimitive.Action>
  );
});
AlertDialogAction.displayName = AlertDialogPrimitive.Action.displayName;

const AlertDialogCancel = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Cancel>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Cancel>
>(({ className, disabled, ...props }, ref) => {
  const pending = React.useContext(AlertDialogPendingContext)?.pending ?? false;
  return (
    <AlertDialogPrimitive.Cancel
      ref={ref}
      className={cn(buttonVariants({ variant: 'outline' }), className)}
      disabled={disabled || pending}
      {...props}
    />
  );
});
AlertDialogCancel.displayName = AlertDialogPrimitive.Cancel.displayName;

export {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
};
