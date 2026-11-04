'use client';

import { useEffect } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';

/**
 * perf/adr/0002: the full project list is not loaded at session start-up. The few pages that analyse every
 * project (/reports, /projects-cadres/[id], /dao/new) load it themselves with this hook; it's a no-op once the
 * store is loaded (fetchProjects skips a hydrated store).
 */
export function useProjectsDataset() {
  const user = useAuthStore(state => state.user);
  useEffect(() => {
    if (user) useProjectStore.getState().fetchProjects();
  }, [user]);
}
