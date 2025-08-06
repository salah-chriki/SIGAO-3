
import type { User, Direction, Division, Project, ProjectMaster, Notification } from './types';
import { fetchFromApi } from './api';


// Cache static data that doesn't change often
export const getUsers = (): Promise<User[]> => fetchFromApi<User[]>('users', { next: { tags: ['users'] } });

export const getDirections = (): Promise<Direction[]> => fetchFromApi<Direction[]>('directions', { next: { tags: ['directions'] } });

export const getDivisions = (): Promise<Division[]> => fetchFromApi<Division[]>('divisions', { next: { tags: ['divisions'] } });

export const getProjects = (): Promise<Project[]> => fetchFromApi<Project[]>('projects', { next: { tags: ['projects'] } });

export const getProjectMasters = (): Promise<ProjectMaster[]> => fetchFromApi<ProjectMaster[]>('projectMasters', { next: { tags: ['projectMasters'] } });

export const getNotifications = (userId: string): Promise<Notification[]> => fetchFromApi<Notification[]>(`notifications?userId=${userId}`, { next: { tags: [`notifications_${userId}`] } });

export const getUser = (id: string): Promise<User | null> => fetchFromApi<User | null>(`users/${id}`, { next: { revalidate: 3600 } });
