'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';

interface AuthErrorHandlerProps {
  children: React.ReactNode;
}

/**
 * Client component that handles authentication errors
 * and clears invalid tokens
 */
export default function AuthErrorHandler({ children }: AuthErrorHandlerProps) {
  const router = useRouter();
  const { isAuthenticated, logout } = useAuthStore();

  useEffect(() => {
    // Listen for authentication errors from API calls
    const handleAuthError = (event: CustomEvent) => {
      if (event.detail?.status === 401) {
        console.warn('Authentication error detected, clearing session');
        logout();
        router.push('/login');
      }
    };

    // Add event listener for auth errors
    window.addEventListener('auth-error', handleAuthError as EventListener);

    return () => {
      window.removeEventListener('auth-error', handleAuthError as EventListener);
    };
  }, [logout, router]);

  return <>{children}</>;
}