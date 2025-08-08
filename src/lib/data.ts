
import type { User, Direction, Division, Project, ProjectMaster, Notification, ProjectKpis, ProjectAdminSummary, HistoryEvent } from './types';
import { fetchFromApi } from './api';


// Cache static data that doesn't change often
export const getUsers = (): Promise<User[]> => fetchFromApi<User[]>('users');

export const getDirections = (): Promise<Direction[]> => fetchFromApi<Direction[]>('directions');

export const getDivisions = (): Promise<Division[]> => fetchFromApi<Division[]>('divisions');

export const getProjects = (): Promise<Project[]> => fetchFromApi<Project[]>('projects');

export const getProjectsForKpis = (): Promise<ProjectKpis[]> => fetchFromApi<ProjectKpis[]>('projects/kpis');

export const getProjectMasters = (): Promise<ProjectMaster[]> => fetchFromApi<ProjectMaster[]>('projectMasters');

export const getNotifications = (userId: string): Promise<Notification[]> => fetchFromApi<Notification[]>(`notifications?userId=${userId}`);

export const getUser = (id: string): Promise<User | null> => fetchFromApi<User | null>(`users/${id}`);

export const getProjectsAdminSummary = (): Promise<ProjectAdminSummary[]> => 
  fetchFromApi<ProjectAdminSummary[]>('projects/admin-summary', { 
    next: { tags: ['projects-admin-summary'] } 
  });

export const getRecentHistory = (): Promise<HistoryEvent[]> => fetchFromApi<HistoryEvent[]>('projects/recent-history');
