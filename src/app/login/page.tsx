'use client';

import LoginForm from '@/components/layout/login-form';
import { LoginSkeleton } from '@/components/ui/loading-skeletons';
import { useAuthStore } from '@/stores/auth-store';
import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { safeReturnPath } from '@/lib/return-path';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function LoginPage() {
  const { isAuthenticated } = useAuthStore();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // If the user is already authenticated, redirect them to the dashboard or previous page
    if (isAuthenticated) {
      const fromParam = searchParams?.get('from');
      router.replace(safeReturnPath(fromParam) ?? '/dashboard');
      return;
    }

    // Simulate a brief loading state check
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 300);

    return () => clearTimeout(timer);
  }, [isAuthenticated, router, searchParams]);

  if (isLoading || isAuthenticated) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
        <div className="w-full max-w-md">
          <LoginSkeleton />
        </div>
      </main>
    );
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
