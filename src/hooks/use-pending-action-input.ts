'use client';

import { useEffect, useState } from 'react';
import { getPendingActionProjects } from '@/lib/data';
import type { Project } from '@/lib/types';

/**
 * The projects the cross-role pending-action rules run on (perf/adr/0002 step 2): the slim list from
 * /projects/pending-action-projects, with exactly the fields the rules read. Used by the Admin/Consultant
 * supervision inbox. Null while that list is still loading, so a caller can show a loading state instead of an
 * empty queue.
 */
export function usePendingActionInput(): Project[] | null {
  const [slim, setSlim] = useState<Project[] | null>(null);
  useEffect(() => {
    getPendingActionProjects()
      .then(setSlim)
      .catch(() => setSlim([]));
  }, []);
  return slim;
}
