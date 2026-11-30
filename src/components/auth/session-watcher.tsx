'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { useAuthStore } from '@/stores/auth-store';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { loginUrlFor } from '@/lib/return-path';

/** Warn this long before the session ends. */
export const SESSION_WARNING_MS = 5 * 60 * 1000;

/** Expiry (ms) of the session placeholder token, or null. */
export function tokenExpiryMs(token: string | null | undefined): number | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Warns before the session expires and, when it does, sends the user to the login page with the page they were on,
 * so they come back to it (and to the draft of the form they were filling) after signing in again.
 * Sessions last 24 h, over the 20 h of WCAG 2.2.1's exception, but losing typed work is the real harm here.
 */
function isInWarningWindow(expiry: number, now: number) {
  return expiry > now && expiry - SESSION_WARNING_MS <= now;
}

export function SessionWatcher() {
  const { token, isAuthenticated, logout } = useAuthStore();
  const pathname = usePathname();
  const router = useRouter();
  const expiry = isAuthenticated ? tokenExpiryMs(token) : null;
  // a session already inside the warning window opens with the warning shown
  const [open, setOpen] = useState(() => !!expiry && isInWarningWindow(expiry, Date.now()));

  useEffect(() => {
    if (!expiry) return;
    const now = Date.now();
    const timers: ReturnType<typeof setTimeout>[] = [];
    // a later session already inside the warning window opens it at once
    if (expiry > now) timers.push(setTimeout(() => setOpen(true), Math.max(0, expiry - SESSION_WARNING_MS - now)));
    // setTimeout holds 32-bit delays (~24.8 days): a 24 h session is well within
    timers.push(
      setTimeout(
        () => {
          setOpen(false);
          // Drafts are saved on pagehide/visibilitychange and on every change; they survive this logout
          logout();
          router.push(loginUrlFor(window.location.pathname + window.location.search, 'expired'));
        },
        Math.max(0, expiry - now)
      )
    );
    return () => timers.forEach(clearTimeout);
  }, [expiry, logout, router]);

  if (!expiry) return null;
  const warnAt = expiry;

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Votre session expire à {format(new Date(warnAt), 'HH:mm')}</AlertDialogTitle>
          <AlertDialogDescription>
            Les formulaires en cours sont enregistrés sur cet appareil. Après une nouvelle connexion, vous reviendrez
            sur cette page et pourrez restaurer votre saisie.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Continuer jusqu’à l’expiration</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              logout();
              router.push(loginUrlFor(pathname, 'renew'));
            }}
          >
            Me reconnecter maintenant
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
