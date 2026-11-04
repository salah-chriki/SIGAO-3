'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { SessionWatcher } from '@/components/auth/session-watcher';
import { loginUrlFor } from '@/lib/return-path';
import { useAuthStore } from '@/stores/auth-store';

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
  const { isAuthenticated, logout, token } = useAuthStore();

  useEffect(() => {
    // Listen for authentication errors from API calls
    const handleAuthError = (event: CustomEvent) => {
      if (event.detail?.status === 401) {
        console.warn('Authentication error detected, clearing session');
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

  // useEffect(() => {
  //   // Proactively check for token expiration
  //   const checkTokenExpiration = () => {
  //     if (isAuthenticated && token) {
  //       if (isTokenExpired(token)) {
  //         console.warn('Token has expired, logging out user');
  //         logout();
  //         router.push('/login');
  //       }
  //     }
  //   };

  //   // Check immediately on mount
  //   checkTokenExpiration();

  //   // Set up interval to check token expiration every minute
  //   const interval = setInterval(checkTokenExpiration, 60 * 1000);

  //   return () => {
  //     clearInterval(interval);
  //   };
  // }, [isAuthenticated, logout, router, token]);

  return (
    <>
      <SessionWatcher />
      {children}
    </>
  );
}
