'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { SessionWatcher } from '@/components/auth/session-watcher';
import { loginUrlFor } from '@/lib/return-path';
import { useAuthStore } from '@/stores/auth-store';
import { logger } from '@/lib/logger';

interface AuthErrorHandlerProps {
  children: React.ReactNode;
}

/**
 * Client component that handles authentication errors
 * and clears invalid tokens
 *
 * This component listens for authentication errors from API calls
 * and handles token expiration by automatically logging out the user
 * and redirecting to the login page.
 */
export default function AuthErrorHandler({ children }: AuthErrorHandlerProps) {
  const router = useRouter();
  const logout = useAuthStore(s => s.logout);

  useEffect(() => {
    // Listen for authentication errors from API calls
    const handleAuthError = (event: CustomEvent) => {
      if (event.detail?.status === 401) {
        logger.warn('Authentication error detected, clearing session');
        logout();
        // Back to this page after signing in; its form draft is kept in this browser
        router.push(loginUrlFor(window.location.pathname + window.location.search, 'expired'));
      }
    };

    // Add event listener for auth errors
    window.addEventListener('auth-error', handleAuthError as EventListener);

    return () => {
      window.removeEventListener('auth-error', handleAuthError as EventListener);
    };
  }, [logout, router]);


  return (
    <>
      <SessionWatcher />
      {children}
    </>
  );
}
