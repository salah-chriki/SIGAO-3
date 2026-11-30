'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getDashboardProjects } from '@/lib/data';
import { takeDashboardProjects } from '@/lib/dashboard-projects';
import type { Project } from '@/lib/types';

/**
 * The projects the role dashboards (ST, SM, CE, SB, SOR, TP) and the "Mes tâches" inbox run their rules on
 * (perf/adr/0002 step 4): the slim list from /projects/dashboard-projects, which carries exactly the fields those
 * views read, loaded once per visit by DashboardProjectsProvider and shared by the inbox and the dashboard below it.
 * `loaded` is false until the list has arrived, so no view shows "nothing to do" before it knows. `error` is true when
 * the list could not be loaded: the views then say so and offer `reload`, instead of showing empty lists.
 */
export interface DashboardProjects {
  projects: Project[];
  loaded: boolean;
  error: boolean;
  reload: () => void;
}

const NOT_LOADED: DashboardProjects = { projects: [], loaded: false, error: false, reload: () => {} };
const DashboardProjectsContext = createContext<DashboardProjects>(NOT_LOADED);

type State = Pick<DashboardProjects, 'projects' | 'loaded' | 'error'>;

export function DashboardProjectsProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  // the last answer and the attempt it answers: while the current attempt has none, the list is loading
  // (the previous projects stay meanwhile)
  const [result, setResult] = useState<{ attempt: number; projects: Project[]; error: boolean } | null>(null);
  // 0: the request login() may have started (takeDashboardProjects); a retry fetches anew
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt(n => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    (attempt === 0 ? takeDashboardProjects() : getDashboardProjects())
      .then(projects => current && setResult({ attempt, projects, error: false }))
      .catch(() => current && setResult({ attempt, projects: [], error: true }));
    return () => {
      current = false;
    };
  }, [enabled, attempt]);

  const loaded = result?.attempt === attempt;
  const state: State = { projects: result?.projects ?? [], loaded, error: loaded && result.error };

  return <DashboardProjectsContext.Provider value={{ ...state, reload }}>{children}</DashboardProjectsContext.Provider>;
}

export function useDashboardProjects(): DashboardProjects {
  return useContext(DashboardProjectsContext);
}
