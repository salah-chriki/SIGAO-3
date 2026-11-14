'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, LinkIcon, Send } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { AuthCard, AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/auth-store';
import { loginUrlFor } from '@/lib/return-path';
import { categorizeError } from '@/lib/error-handling';
import { passwordApiService } from '@/lib/password-api-service';
import { logger } from '@/lib/logger';

/** Time to read the success card before the sign-in page */
const REDIRECT_AFTER_MS = 4000;

/** Opened without the token of the email's link (cut when copied, or typed by hand): say so and give the way on */
function InvalidLink() {
  return (
    <AuthCard
      icon={LinkIcon}
      tone="warning"
      title="Lien de réinitialisation invalide"
      description="Ce lien est incomplet. Ouvrez le lien de l’email tel quel, ou demandez-en un nouveau."
      footer={
        <Button asChild variant="ghost" className="w-full">
          <Link href="/login">
            <ArrowLeft aria-hidden="true" />
            Retour à la connexion
          </Link>
        </Button>
      }
    >
      <Button asChild className="w-full">
        <Link href="/forgot-password">
          <Send aria-hidden="true" />
          Demander un nouveau lien
        </Link>
      </Button>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  useDocumentTitle('Réinitialiser le mot de passe');
  const router = useRouter();
  const token = useSearchParams()?.get('token') ?? null;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const leaving = useRef(false);

  // A session open in this browser (someone else's, on a shared workstation) is closed too; otherwise straight to
  // sign-in. It used to do both at once: a logout overlay and a second redirect racing it.
  const goToSignIn = () => {
    if (leaving.current) return;
    leaving.current = true;
    if (useAuthStore.getState().isAuthenticated) void useAuthStore.getState().logoutAction('password-changed');
    else router.replace(loginUrlFor('', 'password-changed'));
  };

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(goToSignIn, REDIRECT_AFTER_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the reset succeeds
  }, [success]);

  const handleSubmit = async (data: { newPassword: string; token?: string }) => {
    if (!data.token) return;
    setLoading(true);
    setError(null);
    try {
      await passwordApiService.resetPasswordWithToken({ token: data.token, newPassword: data.newPassword });
      // The card says it and offers to sign in now; no toast on top
      setSuccess(true);
    } catch (err) {
      logger.error('Password reset error:', err);
      setError(categorizeError(err).userMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {token ? (
        <ResetPasswordForm
          onSubmit={handleSubmit}
          loading={loading}
          error={error}
          success={success}
          token={token}
          mode="reset"
          back={{ href: '/login', label: 'Retour à la connexion' }}
          onContinue={goToSignIn}
        />
      ) : (
        <InvalidLink />
      )}
    </AuthShell>
  );
}
