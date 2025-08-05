
'use client';

import { useEffect, type PropsWithChildren } from 'react';
import { useUserStore } from '@/stores/user-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import type { User, Direction, Division } from '@/lib/types';

export function StoreProvider({ children, allUsers, directions, divisions }: PropsWithChildren<{ allUsers: User[], directions: Direction[], divisions: Division[] }>) {
  // Initialize lightweight stores immediately with data from the server layout
  useEffect(() => {
    useUserStore.setState({ allUsers });
    useDirectionStore.setState({ directions });
    useDivisionStore.setState({ divisions });
    useUserStore.getState().setHasHydrated(true);
  }, [allUsers, directions, divisions]);

  return <>{children}</>;
}
