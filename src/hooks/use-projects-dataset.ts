'use client';

import { useEffect } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { isFlagOn } from '@/lib/feature-flags';

/**
 * perf/adr/0002 (PER_VIEW_DATA): the full project list is no longer loaded at session start-up, so pages that
 * read useProjectStore().projects load it themselves. A no-op with the flag off (the start-up loads it) and once
 * the store is loaded (fetchProjects skips a hydrated store). `enabled` lets a page that only sometimes reads
 * the list (the dashboard, depending on the role) skip it.
 */
export function useProjectsDataset(enabled = true) {
  const user = useAuthStore((state) => state.user);
  useEffect(() => {
    if (enabled && user && isFlagOn('PER_VIEW_DATA')) useProjectStore.getState().fetchProjects();
  }, [enabled, user]);
}
