
'use client';

import { useEffect, type PropsWithChildren, useState } from 'react';
import { useUserStore } from '@/stores/user-store';

export function StoreProvider({ children }: PropsWithChildren) {
  const [isHydrated, setIsHydrated] = useState(false);

  // This effect runs once on the client to mark hydration as complete
  useEffect(() => {
    useUserStore.persist.rehydrate().then(() => setIsHydrated(true));
  }, []);

  // While rehydrating, you might want to show a loading spinner or nothing at all
  if (!isHydrated) {
    return null; // Or a global loading indicator
  }

  return <>{children}</>;
}
