'use client';

import { useEffect, useRef } from 'react';
import { Clock, LogIn } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useAuthStore } from '@/stores/auth-store';
import { AuthCard, AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';

/** Time to read the card before the sign-in page */
const REDIRECT_AFTER_MS = 4000;

/**
 * Where a server action sends the user when the session token has expired (lib/api.ts). It says what happened and
 * why, then goes to sign-in (which repeats it in its banner). It used to show grey skeleton lines, as if a page were
 * loading, and its timer was never cleared.
 */
export default function SessionExpiredPage() {
  useDocumentTitle('Session expirée');
  const logoutAction = useAuthStore(s => s.logoutAction);
  const leaving = useRef(false);

  const signInAgain = () => {
    if (leaving.current) return;
    leaving.current = true;
    // Clears the cookie and the stores; drafts are kept (an expired session is not an explicit sign-out)
    void logoutAction('expired');
  };

  useEffect(() => {
    const timer = setTimeout(signInAgain, REDIRECT_AFTER_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  return (
    <AuthShell>
      <AuthCard
        icon={Clock}
        tone="warning"
        title="Votre session a expiré"
        description="Pour protéger votre compte, une session a une durée limitée. Les formulaires en cours restent enregistrés sur cet appareil."
      >
        <div className="space-y-4">
          <p role="status" className="text-center text-sm text-muted-foreground">
            Redirection vers la page de connexion dans quelques secondes…
          </p>
          <Button className="w-full" onClick={signInAgain}>
            <LogIn aria-hidden="true" />
            Se reconnecter maintenant
          </Button>
        </div>
      </AuthCard>
    </AuthShell>
  );
}
