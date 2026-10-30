'use client';

import { useEffect } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { isFlagOn } from '@/lib/feature-flags';

/**
 * perf/adr/0002 (PER_VIEW_DATA): the full project list is no longer loaded at session start-up, so pages that
 * read useProjectStore().projects load it themselves. A no-op with the flag off (the start-up loads it) and once
 * the store is loaded (fetchProjects skips a hydrated store).
 */
export function useProjectsDataset() {
  const user = useAuthStore((state) => state.user);
  useEffect(() => {
    if (user && isFlagOn('PER_VIEW_DATA')) useProjectStore.getState().fetchProjects();
  }, [user]);
}
