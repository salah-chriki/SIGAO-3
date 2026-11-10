'use client';

import { useDocumentTitle } from '@/hooks/use-document-title';
import LoginForm from '@/components/layout/login-form';
import { AuthCardSkeleton } from '@/components/ui/loading-skeletons';
import { useAuthStore } from '@/stores/auth-store';
import { useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { safeReturnPath } from '@/lib/return-path';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function LoginPage() {
  useDocumentTitle('Connexion');
  const { isAuthenticated } = useAuthStore();
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    // If the user is already authenticated, redirect them to the dashboard or previous page
    if (isAuthenticated) {
      const fromParam = searchParams?.get('from');
      router.replace(safeReturnPath(fromParam) ?? '/dashboard');
    }
  }, [isAuthenticated, router, searchParams]);

  // Already signed in: the redirect is on its way
  if (isAuthenticated) {
    return <AuthCardSkeleton label="Redirection en cours" fields={2} footer />;
  }

  // Pass the 'from' parameter to the LoginForm component
  const fromParam = searchParams?.get('from');
  const reason = searchParams?.get('reason');
  const returning = !!safeReturnPath(fromParam);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-4">
        {(reason === 'expired' || reason === 'renew') && (
          <Alert role="status">
            <AlertTitle>{reason === 'expired' ? 'Votre session a expiré' : 'Reconnexion'}</AlertTitle>
            <AlertDescription>
              {returning
                ? 'Reconnectez-vous pour revenir à la page où vous étiez. Votre saisie en cours a été conservée sur cet appareil.'
                : 'Reconnectez-vous pour continuer.'}
            </AlertDescription>
          </Alert>
        )}
        <LoginForm from={fromParam} />
      </div>
    </main>
  );
}
