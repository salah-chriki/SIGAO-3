'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Sends the user to /change-password when the password must be changed. Reads the status the session start-up
 * already fetched (auth-store restoreSession / login, which also handle an expired password): it used to ask
 * GET /auth/password-status again on every page, and once more in the SM's dossier view.
 */
export function usePasswordStatus() {
  const router = useRouter();
  const needsChange = useAuthStore(state => state.isAuthenticated && !!state.passwordStatus?.needsChange);

  useEffect(() => {
    if (needsChange && window.location.pathname !== '/change-password') router.push('/change-password');
  }, [needsChange, router]);
}
