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
import type { BottleneckReport, HolidayProposal, Journey, WorkCalendar } from './follow-up';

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
  nature?: string;
  passationMode?: string;
  /** « yes » (inscrit au PPM) or « no » */
  ppm?: string;
  launchYear?: string;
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

/** One line of the audit journal (SIGAO-API Controllers/AuditLogsController.cs, Admin only). */
export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName?: string | null;
  userEmail?: string | null;
  userRole?: string | null;
  operation: string;
  category: string;
  resourceType: string;
  resourceId: string;
  resourceName?: string | null;
  result: string;
  severity: string;
  clientIpAddress?: string | null;
  metadata?: string | null;
}

export interface AuditLogQuery {
  category?: string;
  operation?: string;
  search?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

export const getAuditLogs = (query: AuditLogQuery): Promise<PagedResult<AuditLogEntry>> =>
  fetchFromApi<PagedResult<AuditLogEntry>>(`audit-logs?${pageQueryString(query)}`, { cache: 'no-store' });

export const getAuditOperations = (): Promise<string[]> =>
  fetchFromApi<string[]>('audit-logs/operations', { cache: 'no-store' });

export const getNotifications = (): Promise<Notification[]> =>
  fetchFromApi<Notification[]>(`notifications/my-notifications`);

/** The header bell's data: the latest notifications (30, the API's default) and the counts of all of them */
export interface NotificationFeed {
  items: Notification[];
  total: number;
  unreadCount: number;
}

// The bell used to download every notification ever received (15 MB for a reviewer with 27,000) on each refresh to
// show 30 and count the unread ones; the API now does both (SIGAO-API perf/round-4)
export const getNotificationFeed = (): Promise<NotificationFeed> =>
  fetchFromApi<NotificationFeed>('notifications/my-notifications/feed', { cache: 'no-store' });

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
  /** Who holds the dossier now: ST, SM, SB, CE, COMMISSION, TITULAIRE, CONTROLE, DELAI_LEGAL (SIGAO-API DossierHold) */
  holder?: string;
  /** 'warning' (attente longue or bloqué) or 'critical' (bloqué), against the stage's thresholds */
  wait?: string;
  /** At least this many working days with the current holder */
  minDays?: string;
  /** Arrived at the current stage between these days (yyyy-MM-dd) */
  arrivedFrom?: string;
  arrivedTo?: string;
  /** Column sort (SIGAO-API Utilities/SummarySort): a key, '-' first for descending. Absent: newest first. */
  sort?: string;
  page?: number;
  /** 0: every matching row (Export) */
  pageSize?: number;
}

// perf/adr/0002: /daos filtered and paged on the server (search rules: lib/search-text.ts)
export const getProjectsSummaryPage = (query: ProjectsSummaryQuery): Promise<{ items: unknown[]; total: number }> => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    // 'all' (useUrlFilters' ANY) is no filter: numeric and date parameters would refuse it
    if (value !== undefined && value !== '' && value !== 'all') params.set(key, String(value));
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

/** One appel d'offres of /reports/delais (GET /projects/delay-report): only what the milestone delay report reads. */
export interface DelayReportRow {
  id: string;
  name: string;
  reference?: string | null;
  directionId: string;
  divisionId: string;
  expectedLaunchDate: string;
  /** Sum of the lots' estimated budgets */
  estimatedBudget: number;
  lotCount: number;
  /** CE validation and milestone entries only, newest first (as in the full project's history) */
  history: Pick<HistoryEvent, 'action' | 'timestamp' | 'actionDate' | 'marketId'>[];
  /** The DAO's markets that are not closed, in lot order */
  markets: { id: string; reference: string; stage: string; awardedAmount: number }[];
}

// perf/adr/0002: the input of /reports/delais, instead of the full project list
export const getDelayReport = (): Promise<DelayReportRow[]> =>
  fetchFromApi<DelayReportRow[]>('projects/delay-report', { cache: 'no-store' });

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

// Where the dossier stands and its journey (SIGAO-API GET projects/{id}/journey, Services/DossierHoldService)
export const getProjectJourney = (id: string): Promise<Journey> =>
  fetchFromApi<Journey>(`projects/${encodeURIComponent(id)}/journey`, { cache: 'no-store' });

// The working-day calendar and the per-stage wait thresholds (SIGAO-API WorkCalendarController)
export const getWorkCalendar = (): Promise<WorkCalendar> =>
  fetchFromApi<WorkCalendar>('work-calendar', { cache: 'no-store' });

/** What the calendar proposes for a year (legal list + estimated feasts) against what it holds (Admin, FunctionalAdmin). */
export const getHolidayProposal = (year: number): Promise<HolidayProposal> =>
  fetchFromApi<HolidayProposal>(`work-calendar/holidays/proposal/${year}`, { cache: 'no-store' });

// « Délais et goulets » (SIGAO-API GET projects/bottlenecks, Services/BottleneckService)
export const getBottlenecks = (from?: string, to?: string): Promise<BottleneckReport> => {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const query = params.toString();
  return fetchFromApi<BottleneckReport>(`projects/bottlenecks${query ? `?${query}` : ''}`, { cache: 'no-store' });
};
