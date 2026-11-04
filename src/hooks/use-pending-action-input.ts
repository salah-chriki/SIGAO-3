'use client';

import { useEffect, useState } from 'react';
import { useProjectStore } from '@/stores/project-store';
import { isFlagOn } from '@/lib/feature-flags';
import { getPendingActionProjects } from '@/lib/data';
import type { Project } from '@/lib/types';

/**
 * The projects the cross-role pending-action rules run on. With PER_VIEW_DATA on (perf/adr/0002 step 2) a slim list
 * from /projects/pending-action-projects with exactly the fields the rules read, instead of the full project list.
 * Shared by the admin pending-actions widget and the supervision inbox. Null while that list is still loading, so
 * a caller can show a loading state instead of an empty queue.
 */
export function usePendingActionInput(): Project[] | null {
  const { projects, _hydrated } = useProjectStore();
  const perViewData = isFlagOn('PER_VIEW_DATA');
  const [slim, setSlim] = useState<Project[] | null>(null);
  useEffect(() => {
    if (perViewData)
      getPendingActionProjects()
        .then(setSlim)
        .catch(() => setSlim([]));
  }, [perViewData]);
  if (perViewData) return slim;
  return _hydrated || projects.length > 0 ? projects : null;
}
