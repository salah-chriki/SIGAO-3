'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { AuthShell } from '@/components/auth/auth-shell';
import { SplashSkeleton } from '@/components/ui/loading-skeletons';
import { useAuthStore } from '@/stores/auth-store';
import { clearDrafts } from '@/lib/form-drafts';
import { categorizeError } from '@/lib/error-handling';
import { passwordApiService } from '@/lib/password-api-service';
import { logger } from '@/lib/logger';

/** Time to read the success card before the sign-in page */
const REDIRECT_AFTER_MS = 4000;

export default function ChangePasswordPage() {
  useDocumentTitle('Changer le mot de passe');
  const router = useRouter();
  const fromProfile = useSearchParams()?.get('from') === 'profile';
  const { user, token, isAuthenticated, passwordStatus, logoutAction } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const leaving = useRef(false);

  useEffect(() => {
    if (!token) router.replace('/login');
  }, [token, router]);

  // The password must be changed before anything else: either the status says so, or the session could not be
  // validated because the password has expired (the store sends the user here with the token only)
  const forced = !!(passwordStatus?.needsChange || passwordStatus?.isExpired) || !isAuthenticated;

  // A new password ends the session: everything is cleared and the user signs in again with it
  const signInAgain = () => {
    if (leaving.current) return;
    leaving.current = true;
    void logoutAction('password-changed');
  };

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(signInAgain, REDIRECT_AFTER_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the change succeeds
  }, [success]);

  const handleSubmit = async (data: { currentPassword?: string; newPassword: string }) => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      await passwordApiService.changePassword(
        { currentPassword: data.currentPassword || '', newPassword: data.newPassword },
        token
      );
      // The card says it and offers to sign in now; no toast on top
      setSuccess(true);
    } catch (err) {
      logger.error('Change password error:', err);
      setError(categorizeError(err).userMessage);
    } finally {
      setLoading(false);
    }
  };

  // On its way to /login: the splash rather than a blank screen
  if (!token) return <SplashSkeleton label="Redirection vers la page de connexion" />;

  const back = forced
    ? {
        label: 'Se déconnecter',
        onClick: () => {
          if (user?.id) clearDrafts(user.id);
          void logoutAction();
        },
      }
    : { href: fromProfile ? '/profile' : '/dashboard', label: fromProfile ? 'Retour au profil' : 'Retour à SIGAO' };

  return (
    <AuthShell>
      <ResetPasswordForm
        onSubmit={handleSubmit}
        loading={loading}
        error={error}
        success={success}
        mode="change"
        forced={forced}
        back={back}
        onContinue={signInAgain}
      />
    </AuthShell>
  );
}
