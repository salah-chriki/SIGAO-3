
import type { User, Direction, Division, Project, ProjectMaster, Notification, ProjectKpis, ProjectSummary, HistoryEvent } from './types';
import { fetchFromApi } from './api';


// Cache static data that doesn't change often
export const getUsers = (): Promise<User[]> => fetchFromApi<User[]>('users');

export const getDirections = (): Promise<Direction[]> => fetchFromApi<Direction[]>('directions');

export const getDivisions = (): Promise<Division[]> => fetchFromApi<Division[]>('divisions');

export const getProjects = (): Promise<Project[]> => fetchFromApi<Project[]>('projects');

export const getProjectsForKpis = (): Promise<ProjectKpis[]> => fetchFromApi<ProjectKpis[]>('projects/kpis');

export const getProjectMasters = (): Promise<ProjectMaster[]> => fetchFromApi<ProjectMaster[]>('projectMasters');

export const getNotifications = (): Promise<Notification[]> => fetchFromApi<Notification[]>(`notifications/my-notifications`);

export const getUser = (id: string): Promise<User | null> => fetchFromApi<User | null>(`users/${id}`);

export const getProjectsSummary = (): Promise<ProjectSummary[]> =>
  fetchFromApi<ProjectSummary[]>('projects/summary', {
    next: { tags: ['projects-summary'] }
  });

export const getRecentHistory = (): Promise<HistoryEvent[]> => fetchFromApi<HistoryEvent[]>('projects/recent-history');
export const getProjectActors = (projectId: string): Promise<User[]> => fetchFromApi<User[]>(`projects/${projectId}/access`);
