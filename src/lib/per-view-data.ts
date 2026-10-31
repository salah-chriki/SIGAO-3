/**
 * perf/adr/0002 (PER_VIEW_DATA): which dashboards still read the full project list (useProjectStore().projects).
 * The Admin/Consultant dashboard stopped in step 2: its only reader, the pending-actions widget, gets a slim
 * list of its own. The role dashboards keep reading it until step 4.
 */
const DASHBOARDS_WITHOUT_PROJECT_LIST = ['Admin', 'Consultant'];

export function dashboardReadsProjectList(role: string | undefined): boolean {
  return !DASHBOARDS_WITHOUT_PROJECT_LIST.includes(role ?? '');
}
