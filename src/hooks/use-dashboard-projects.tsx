'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { takeDashboardProjects } from '@/lib/dashboard-projects';
import type { Project } from '@/lib/types';

/**
 * The projects the role dashboards (ST, SM, CE, SB, SOR, TP) and the "Mes tâches" inbox run their rules on
 * (perf/adr/0002 step 4): the slim list from /projects/dashboard-projects, which carries exactly the fields those
 * views read, loaded once per visit by DashboardProjectsProvider and shared by the inbox and the dashboard below it.
 * `loaded` is false until the list has arrived, so the inbox can show a loading state instead of an empty queue.
 */
export interface DashboardProjects {
  projects: Project[];
  loaded: boolean;
}

const NOT_LOADED: DashboardProjects = { projects: [], loaded: false };
const DashboardProjectsContext = createContext<DashboardProjects>(NOT_LOADED);

export function DashboardProjectsProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [value, setValue] = useState<DashboardProjects>(NOT_LOADED);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    takeDashboardProjects()
      .then(projects => current && setValue({ projects, loaded: true }))
      // a failed load shows the dashboards empty instead of blocking the page
      .catch(() => current && setValue({ projects: [], loaded: true }));
    return () => {
      current = false;
    };
  }, [enabled]);
  return <DashboardProjectsContext.Provider value={value}>{children}</DashboardProjectsContext.Provider>;
}

export function useDashboardProjects(): DashboardProjects {
  return useContext(DashboardProjectsContext);
}
