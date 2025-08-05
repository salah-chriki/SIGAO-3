
'use client';

import { useEffect, type PropsWithChildren, useState } from 'react';
import { useUserStore } from '@/stores/user-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';

export function StoreProvider({ children }: PropsWithChildren) {
  const [isHydrated, setIsHydrated] = useState(false);

  // This effect runs once on the client to mark hydration as complete
  useEffect(() => {
    useUserStore.persist.rehydrate().then(() => setIsHydrated(true));
  }, []);
  
  // This effect will fetch initial global data once the store is hydrated
  useEffect(() => {
      if(isHydrated) {
        useUserStore.getState().fetchAllUsers();
        useDirectionStore.getState().fetchDirections();
        useDivisionStore.getState().fetchDivisions();
      }
  }, [isHydrated])

  // While rehydrating, you might want to show a loading spinner or nothing at all
  if (!isHydrated) {
    return null; // Or a global loading indicator
  }

  return <>{children}</>;
}
