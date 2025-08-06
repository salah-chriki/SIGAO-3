
'use client';

import { useEffect, type PropsWithChildren, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';

export function StoreProvider({ children }: PropsWithChildren) {
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    // This effect runs once on the client to mark auth store hydration as complete
    useAuthStore.persist.rehydrate().then(() => setIsHydrated(true));
  }, []);

  if (!isHydrated) {
    return null; // Or a global loading indicator
  }

  return <>{children}</>;
}
