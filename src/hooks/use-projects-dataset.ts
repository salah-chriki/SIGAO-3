'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';

/**
 * perf/adr/0002: the full project list is not loaded at session start-up. The few pages that analyse every
 * project (/reports, /projects-cadres/[id], /dao/new) load it themselves with this hook; it's a no-op once the
 * store is loaded (fetchProjects skips a hydrated store).
 *
 * `loaded` is true once the list is in the store; `failed` once the request ended without it. While neither is true
 * the list is loading: show a placeholder, not an empty list or zero figures.
 */
export function useProjectsDataset() {
  const user = useAuthStore(state => state.user);
  const loaded = useProjectStore(state => state._hydrated);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!user) return;
    let current = true;
    setSettled(false);
    Promise.resolve(useProjectStore.getState().fetchProjects()).finally(() => {
      if (current) setSettled(true);
    });
    return () => {
      current = false;
    };
  }, [user]);

  return { loaded, failed: settled && !loaded };
}
