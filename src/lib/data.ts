import type {
  User,
  Direction,
  Division,
  Project,
  ProjectMaster,
  Notification,
  ProjectKpis,
  ProjectSummary,
  HistoryEvent,
} from './types';
import { fetchFromApi } from './api';
import type { AlertsResponse } from './alerts';

// Cache static data that doesn't change often
export const getUsers = (): Promise<User[]> => fetchFromApi<User[]>('users');

export const getDirections = (): Promise<Direction[]> => fetchFromApi<Direction[]>('directions');

export const getDivisions = (): Promise<Division[]> => fetchFromApi<Division[]>('divisions');

export const getProjects = (): Promise<Project[]> => fetchFromApi<Project[]>('projects');

export const getProjectsForKpis = (): Promise<ProjectKpis[]> => fetchFromApi<ProjectKpis[]>('projects/kpis');

export const getProjectMasters = (): Promise<ProjectMaster[]> => fetchFromApi<ProjectMaster[]>('projectMasters');

/** One page of a list the server filters and pages ({ items, total }) */
export interface PagedResult<T> {
  items: T[];
  total: number;
}

export interface UsersPageQuery {
  search?: string;
  role?: string;
  directionId?: string;
  divisionId?: string;
  /** Account status (SIGAO-API Utilities/AccountStatus): active, inactive, locked, password, never */
  status?: string;
  page: number;
  pageSize: number;
}

export interface ProjectMastersPageQuery {
  search?: string;
  directionId?: string;
  divisionId?: string;
  priority?: string;
  page: number;
  pageSize: number;
}

// 'all' is the filter dropdowns' "no filter"; the server takes it as such, so it is not sent
function pageQueryString(query: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'all') params.set(key, String(value));
  }
  return params.toString();
}

// The /users page's list, filtered and paged on the server (same scope and order as getUsers)
export const getUsersPage = (query: UsersPageQuery): Promise<PagedResult<User>> =>
  fetchFromApi<PagedResult<User>>(`users/page?${pageQueryString(query)}`, { cache: 'no-store' });

// The /projects-cadres page's list, filtered and paged on the server (same scope and order as getProjectMasters)
export const getProjectMastersPage = (query: ProjectMastersPageQuery): Promise<PagedResult<ProjectMaster>> =>
  fetchFromApi<PagedResult<ProjectMaster>>(`projectMasters/page?${pageQueryString(query)}`, { cache: 'no-store' });

export const getNotifications = (): Promise<Notification[]> =>
  fetchFromApi<Notification[]>(`notifications/my-notifications`);

export const getUser = (id: string): Promise<User | null> => fetchFromApi<User | null>(`users/${id}`);

export const getProjectsSummary = (): Promise<ProjectSummary[]> =>
  fetchFromApi<ProjectSummary[]>('projects/summary', {
    next: { tags: ['projects-summary'] },
  });

export interface ProjectsSummaryQuery {
  search?: string;
  directionId?: string;
  divisionId?: string;
  stage?: string;
  projectMaster?: string;
  /** A role (ST, SM, CE, SB): the dossiers waiting on it (SIGAO-API Utilities/DaoFollowUp, same rules as lib/task-inbox) */
  waitingFor?: string;
  /** 'late': planned launch passed, AO not launched; 'correction': back with the ST after remarks */
  situation?: string;
  launchYear?: string;
  nature?: string;
  passationMode?: string;
  priority?: string;
  page?: number;
  /** 0: every matching row (Export) */
  pageSize?: number;
}

// perf/adr/0002: /daos filtered and paged on the server (search rules: lib/search-text.ts)
export const getProjectsSummaryPage = (query: ProjectsSummaryQuery): Promise<{ items: unknown[]; total: number }> => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  if ([...params.keys()].length === 0) params.set('pageSize', '0'); // any parameter selects the paged form
  return fetchFromApi(`projects/summary?${params.toString()}`, { cache: 'no-store' });
};

export interface ProjectsSummaryFacets {
  directionIds: string[];
  /** Absent from an API older than the division filter */
  divisionIds?: string[];
  stages: string[];
  projectMasterIds: string[];
  /** Absent from an API older than the follow-up filters */
  natures?: string[];
  passationModes?: string[];
  priorities?: string[];
  launchYears?: number[];
}

export const getProjectsSummaryFacets = (): Promise<ProjectsSummaryFacets> =>
  fetchFromApi('projects/summary/facets', { cache: 'no-store' });

// perf/adr/0002 step 2: the input of the Admin dashboard's pending-actions widget, instead of the full project list
export const getPendingActionProjects = (): Promise<Project[]> =>
  fetchFromApi<Project[]>('projects/pending-action-projects', { cache: 'no-store' });

// perf/adr/0002 step 4: the input of the role dashboards and the "Mes tâches" inbox, instead of the full project list.
// Every project in the user's scope with only the fields those views read (same values as GET /projects).
export const getDashboardProjects = (): Promise<Project[]> =>
  fetchFromApi<Project[]>('projects/dashboard-projects', { cache: 'no-store' });

// The latest events of the user's scope; directionId keeps one direction's (filtered on the server, so a quiet
// direction still gets its own latest events)
export const getRecentHistory = (limit?: number, directionId?: string): Promise<HistoryEvent[]> => {
  const query = pageQueryString({ limit, directionId });
  return fetchFromApi<HistoryEvent[]>(query ? `projects/recent-history?${query}` : 'projects/recent-history');
};
export const getProjectActors = (projectId: string): Promise<User[]> =>
  fetchFromApi<User[]>(`projects/${projectId}/access`);

// Is a DAO / market reference free? (audit R17) excludeId: the DAO's project id, or the market id
export const checkReference = (
  kind: 'dao' | 'market',
  reference: string,
  excludeId?: string
): Promise<{ available: boolean; usedBy?: string | null }> =>
  fetchFromApi(
    `projects/reference-check?kind=${kind}&reference=${encodeURIComponent(reference)}${excludeId ? `&excludeId=${encodeURIComponent(excludeId)}` : ''}`
  );

// The alert centre (lib/alerts.ts): computed by the API on each request, never cached
export const getAlerts = (projectId?: string): Promise<AlertsResponse> =>
  fetchFromApi<AlertsResponse>(projectId ? `alerts?projectId=${encodeURIComponent(projectId)}` : 'alerts', {
    cache: 'no-store',
  });
