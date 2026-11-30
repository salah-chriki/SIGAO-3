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
  // the answer to one attempt: while the current attempt has none, the list is loading
  const [result, setResult] = useState<{ attempt: number; projects: Project[]; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt(n => n + 1), []);

  useEffect(() => {
    let current = true;
    getPendingActionProjects()
      .then(list => current && setResult({ attempt, projects: list, error: false }))
      .catch(() => current && setResult({ attempt, projects: [], error: true }));
    return () => {
      current = false;
    };
  }, [attempt]);

  const settled = result?.attempt === attempt ? result : null;
  return { projects: settled?.projects ?? null, error: settled?.error ?? false, reload };
}
