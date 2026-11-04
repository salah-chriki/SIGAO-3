'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useProjectStore } from '@/stores/project-store';
import { isFlagOn } from '@/lib/feature-flags';
import { takeDashboardProjects } from '@/lib/dashboard-projects';
import type { Project } from '@/lib/types';

/**
 * The projects the role dashboards (ST, SM, CE, SB, SOR, TP) and the "Mes tâches" inbox run their rules on.
 * With PER_VIEW_DATA on (perf/adr/0002 step 4) the slim list from /projects/dashboard-projects, which carries exactly
 * the fields those views read, loaded once per visit by DashboardProjectsProvider and shared by the inbox and the
 * dashboard below it. With the flag off, the full project list from the store, as before (branch by abstraction).
 * `loaded` is false until the list has arrived, so the inbox can show a loading state instead of an empty queue.
 */
export interface DashboardProjects {
  projects: Project[];
  loaded: boolean;
}

const NOT_LOADED: DashboardProjects = { projects: [], loaded: false };
const DashboardProjectsContext = createContext<DashboardProjects>(NOT_LOADED);

export function DashboardProjectsProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const perViewData = isFlagOn('PER_VIEW_DATA');
  const [value, setValue] = useState<DashboardProjects>(NOT_LOADED);
  useEffect(() => {
    if (!perViewData || !enabled) return;
    let current = true;
    takeDashboardProjects()
      .then(projects => current && setValue({ projects, loaded: true }))
      // as with the full list before: a failed load shows the dashboards empty instead of blocking the page
      .catch(() => current && setValue({ projects: [], loaded: true }));
    return () => {
      current = false;
    };
  }, [perViewData, enabled]);
  return <DashboardProjectsContext.Provider value={value}>{children}</DashboardProjectsContext.Provider>;
}

export function useDashboardProjects(): DashboardProjects {
  const fromProvider = useContext(DashboardProjectsContext);
  const projects = useProjectStore(state => state.projects);
  const loaded = useProjectStore(state => state._hydrated);
  if (isFlagOn('PER_VIEW_DATA')) return fromProvider;
  return { projects, loaded };
}
