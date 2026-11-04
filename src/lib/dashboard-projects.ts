/**
 * perf/adr/0002 step 4 (PER_VIEW_DATA): login() starts the role home's request while it finishes the session
 * start-up, and the dashboard picks that request up when it mounts instead of starting its own. Loading the list
 * only after the dashboard mounted made SM login slower in step 1 (perf/migration/step1-journeys-off-vs-on.md).
 * A request is used once: a later visit to the dashboard fetches fresh data.
 */
import { getDashboardProjects } from './data';
import type { Project } from './types';

let pending: Promise<Project[]> | null = null;

export function prefetchDashboardProjects(): void {
  pending = getDashboardProjects();
  pending.catch(() => {}); // the dashboard handles the error; this only avoids an unhandled-rejection report
}

export function takeDashboardProjects(): Promise<Project[]> {
  const request = pending ?? getDashboardProjects();
  pending = null;
  return request;
}
