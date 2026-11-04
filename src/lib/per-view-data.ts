/**
 * perf/adr/0002 (PER_VIEW_DATA): which home pages read which per-view list.
 * - Admin and Consultant (step 2): the supervision inbox and the pending-actions widget read the slim
 *   /projects/pending-action-projects list.
 * - Every other role (step 4): the "Mes tâches" inbox and the role dashboard read the slim
 *   /projects/dashboard-projects list.
 * No dashboard reads the full project list (useProjectStore().projects) any more with the flag on.
 */
const ROLES_WITHOUT_DASHBOARD_PROJECTS = ['Admin', 'Consultant', 'FunctionalAdmin'];

export function homeReadsDashboardProjects(role: string | undefined): boolean {
  return !!role && !ROLES_WITHOUT_DASHBOARD_PROJECTS.includes(role);
}
