'use client';

import { useCallback, useEffect, useState } from 'react';
import { getPendingActionProjects } from '@/lib/data';
import type { Project } from '@/lib/types';

export interface PendingActionInput {
  /** Null while the list is loading, so a caller shows a loading state instead of an empty queue. */
  projects: Project[] | null;
  /** The list could not be loaded: say so and offer `reload`, rather than an empty queue. */
  error: boolean;
  reload: () => void;
}

/**
 * The projects the cross-role pending-action rules run on (perf/adr/0002 step 2): the slim list from
 * /projects/pending-action-projects, with exactly the fields the rules read. Used by the Admin/Consultant
 * supervision inbox.
 */
export function usePendingActionInput(): PendingActionInput {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt(n => n + 1), []);

  useEffect(() => {
    let current = true;
    setProjects(null);
    setError(false);
    getPendingActionProjects()
      .then(list => current && setProjects(list))
      .catch(() => {
        if (!current) return;
        setProjects([]);
        setError(true);
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  return { projects, error, reload };
}
