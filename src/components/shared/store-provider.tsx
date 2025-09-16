
'use client';

import { useEffect, type PropsWithChildren, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';

export function StoreProvider({ children }: PropsWithChildren) {
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    const initializeAuth = async () => {
      // Rehydrate persisted state (token)
      await useAuthStore.persist.rehydrate();
      // Restore session (fetch user data)
      await useAuthStore.getState().restoreSession();
      setIsHydrated(true);
    };

    initializeAuth();
  }, []);

  if (!isHydrated) {
    return null; // Or a global loading indicator
  }

  return <>{children}</>;
}
