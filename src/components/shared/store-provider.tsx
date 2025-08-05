
'use client';

import { useEffect, type PropsWithChildren, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';

export function StoreProvider({ children }: PropsWithChildren) {
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    // This effect runs once on the client to mark auth store hydration as complete
    useAuthStore.persist.rehydrate().then(() => setIsHydrated(true));
  }, []);
  
  useEffect(() => {
      // This effect will fetch initial global data once the store is hydrated
      if(isHydrated) {
        useDirectionStore.getState().fetchDirections();
        useDivisionStore.getState().fetchDivisions();
      }
  }, [isHydrated])

  if (!isHydrated) {
    return null; // Or a global loading indicator
  }

  return <>{children}</>;
}
