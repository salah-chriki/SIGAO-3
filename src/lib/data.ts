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
import { getFromBrowser } from './browser-api';
import type { ProjectMasterOption } from '@/models/project-master';
import type { AlertsResponse } from './alerts';
import type { BottleneckReport, HolidayProposal, Journey, WorkCalendar } from './follow-up';

// The session's start-up datasets (stores, loaded together on every page load) come from the browser
// (getFromBrowser): as server actions they ran one after the other, ~1.5 s before the last one arrived
export const getUsers = (): Promise<User[]> => getFromBrowser<User[]>('users');

export const getDirections = (): Promise<Direction[]> => getFromBrowser<Direction[]>('directions');

export const getDivisions = (): Promise<Division[]> => getFromBrowser<Division[]>('divisions');

export const getProjects = (): Promise<Project[]> => getFromBrowser<Project[]>('projects');

export const getProjectsForKpis = (): Promise<ProjectKpis[]> => getFromBrowser<ProjectKpis[]>('projects/kpis');

export const getProjectMasters = (): Promise<ProjectMaster[]> => getFromBrowser<ProjectMaster[]>('projectMasters');

/** Every project of the scope with only what a picker reads (the full list was 2 MB for an Admin of 3,500 projects) */
// An API older than the endpoint answers 404: the full list then serves (the same projects, more fields)
export const getProjectMasterOptions = (): Promise<ProjectMasterOption[]> =>
  getFromBrowser<ProjectMasterOption[]>('projectMasters/options').catch((error: { status?: number }) => {
    if (error?.status === 404) return getProjectMasters();
    throw error;
  });

/** One project, whole (its page, the DAO's « Projet » details) */
export const getProjectMaster = (id: string): Promise<ProjectMaster> =>
  getFromBrowser<ProjectMaster>(`projectMasters/${encodeURIComponent(id)}`);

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
  getFromBrowser<PagedResult<User>>(`users/page?${pageQueryString(query)}`);

// The /projects-cadres page's list, filtered and paged on the server (same scope and order as getProjectMasters)
export const getProjectMastersPage = (query: ProjectMastersPageQuery): Promise<PagedResult<ProjectMaster>> =>
  getFromBrowser<PagedResult<ProjectMaster>>(`projectMasters/page?${pageQueryString(query)}`);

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
  getFromBrowser<PagedResult<AuditLogEntry>>(`audit-logs?${pageQueryString(query)}`);

export const getAuditOperations = (): Promise<string[]> => getFromBrowser<string[]>('audit-logs/operations');

export const getNotifications = (): Promise<Notification[]> =>
  getFromBrowser<Notification[]>(`notifications/my-notifications`);

/** The header bell's data: the latest notifications (30, the API's default) and the counts of all of them */
export interface NotificationFeed {
  items: Notification[];
  total: number;
  unreadCount: number;
}

// The bell used to download every notification ever received (15 MB for a reviewer with 27,000) on each refresh to
// show 30 and count the unread ones; the API now does both (SIGAO-API perf/round-4)
export const getNotificationFeed = (): Promise<NotificationFeed> =>
  getFromBrowser<NotificationFeed>('notifications/my-notifications/feed');

export const getUser = (id: string): Promise<User | null> => getFromBrowser<User | null>(`users/${id}`);

export const getProjectsSummary = (): Promise<ProjectSummary[]> => getFromBrowser<ProjectSummary[]>('projects/summary');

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
  return getFromBrowser(`projects/summary?${params.toString()}`);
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

export const getProjectsSummaryFacets = (): Promise<ProjectsSummaryFacets> => getFromBrowser('projects/summary/facets');

// perf/adr/0002 step 2: the input of the Admin dashboard's pending-actions widget, instead of the full project list
export const getPendingActionProjects = (): Promise<Project[]> =>
  getFromBrowser<Project[]>('projects/pending-action-projects');

// perf/adr/0002 step 4: the input of the role dashboards and the "Mes tâches" inbox, instead of the full project list.
// Every project in the user's scope with only the fields those views read (same values as GET /projects).
export const getDashboardProjects = (): Promise<Project[]> => getFromBrowser<Project[]>('projects/dashboard-projects');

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
  getFromBrowser<DelayReportRow[]>('projects/delay-report');

// The latest events of the user's scope; directionId keeps one direction's (filtered on the server, so a quiet
// direction still gets its own latest events)
export const getRecentHistory = (limit?: number, directionId?: string): Promise<HistoryEvent[]> => {
  const query = pageQueryString({ limit, directionId });
  return getFromBrowser<HistoryEvent[]>(query ? `projects/recent-history?${query}` : 'projects/recent-history');
};
export const getProjectActors = (projectId: string): Promise<User[]> =>
  getFromBrowser<User[]>(`projects/${projectId}/access`);

// Is a DAO / market reference free? (audit R17) excludeId: the DAO's project id, or the market id
export const checkReference = (
  kind: 'dao' | 'market',
  reference: string,
  excludeId?: string
): Promise<{ available: boolean; usedBy?: string | null }> =>
  getFromBrowser(
    `projects/reference-check?kind=${kind}&reference=${encodeURIComponent(reference)}${excludeId ? `&excludeId=${encodeURIComponent(excludeId)}` : ''}`
  );

// The alert centre (lib/alerts.ts): computed by the API on each request, never cached. `top`: only the N most urgent,
// with the count of all of them (the header button and the dashboard digest)
export const getAlerts = (projectId?: string, top?: number): Promise<AlertsResponse> => {
  const params = new URLSearchParams();
  if (projectId) params.set('projectId', projectId);
  if (top) params.set('top', String(top));
  const query = params.toString();
  return getFromBrowser<AlertsResponse>(query ? `alerts?${query}` : 'alerts');
};

/** The dossier page's project (GET /projects/{id}/full); 403 (out of scope) and 404 come back as values */
export async function getProjectInScope<P>(id: string): Promise<{ project: P } | { status: 403 | 404 }> {
  try {
    return { project: await getFromBrowser<P>(`projects/${encodeURIComponent(id)}/full`) };
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status === 403 || status === 404) return { status };
    throw error;
  }
}

// Where the dossier stands and its journey (SIGAO-API GET projects/{id}/journey, Services/DossierHoldService)
export const getProjectJourney = (id: string): Promise<Journey> =>
  getFromBrowser<Journey>(`projects/${encodeURIComponent(id)}/journey`);

// The working-day calendar and the per-stage wait thresholds (SIGAO-API WorkCalendarController)
export const getWorkCalendar = (): Promise<WorkCalendar> => getFromBrowser<WorkCalendar>('work-calendar');

/** What the calendar proposes for a year (legal list + estimated feasts) against what it holds (Admin, FunctionalAdmin). */
export const getHolidayProposal = (year: number): Promise<HolidayProposal> =>
  getFromBrowser<HolidayProposal>(`work-calendar/holidays/proposal/${year}`);

// « Délais et goulets » (SIGAO-API GET projects/bottlenecks, Services/BottleneckService)
export const getBottlenecks = (from?: string, to?: string): Promise<BottleneckReport> => {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const query = params.toString();
  return getFromBrowser<BottleneckReport>(`projects/bottlenecks${query ? `?${query}` : ''}`);
};
