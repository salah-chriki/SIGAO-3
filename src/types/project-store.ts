/**
 * TypeScript interface definitions for ProjectStore
 * This file contains the complete interface definition for the ProjectStore
 * including all methods and state properties
 */

import type { Project, ProjectAdminSummary, ProjectKpis, HistoryEvent } from '@/models/project';
import type { DocumentCategory } from '@/lib/types';

/**
 * Complete interface for ProjectStore state and methods
 * This interface defines all the functionality available in the ProjectStore
 */
export interface ProjectStoreState {
  // State properties
  projects: Project[];
  adminSummaryProjects: ProjectAdminSummary[];
  projectsForKpis: ProjectKpis[];
  recentHistory: HistoryEvent[];
  
  // Hydration and loading states
  _hydrated: boolean;
  _adminSummaryHydrated: boolean;
  _adminSummaryLoading: boolean;
  _adminSummaryError: string | null;
  _recentHistoryHydrated: boolean;
  _projectsForKpisHydrated: boolean;

  // Data fetching methods
  fetchProjects: () => Promise<void>;
  fetchAdminSummary: () => Promise<void>;
  fetchProjectsForKpis: () => Promise<void>;
  fetchRecentHistory: () => Promise<void>;

  // Project manipulation methods
  updateProject: (project: Project) => Promise<void>;
  addProject: (project: Project) => Promise<Project | undefined>;
  
  /**
   * Creates a new project with document attachments
   * This method handles multipart/form-data upload to the backend
   * 
   * @param project - Project data to create
   * @param files - Array of File objects to upload as attachments
   * @param categories - Array of document categories corresponding to files
   * @returns Promise resolving to created Project or undefined on failure
   * @throws Error with user-friendly message on validation or upload failure
   */
  addProjectWithDocuments: (
    project: Project, 
    files: File[], 
    categories: DocumentCategory[]
  ) => Promise<Project | undefined>;

  // Utility methods
  reset: () => void;
}

/**
 * Type for the ProjectStore hook return value
 * This is what useProjectStore() returns
 */
export type ProjectStore = ProjectStoreState;

/**
 * Type for ProjectStore actions (methods only)
 * Useful for extracting just the action methods from the store
 */
export type ProjectStoreActions = Pick<ProjectStoreState, 
  | 'fetchProjects'
  | 'fetchAdminSummary' 
  | 'fetchProjectsForKpis'
  | 'fetchRecentHistory'
  | 'updateProject'
  | 'addProject'
  | 'addProjectWithDocuments'
  | 'reset'
>;

/**
 * Type for ProjectStore state properties (data only)
 * Useful for extracting just the state data from the store
 */
export type ProjectStoreData = Pick<ProjectStoreState,
  | 'projects'
  | 'adminSummaryProjects'
  | 'projectsForKpis'
  | 'recentHistory'
  | '_hydrated'
  | '_adminSummaryHydrated'
  | '_adminSummaryLoading'
  | '_adminSummaryError'
  | '_recentHistoryHydrated'
  | '_projectsForKpisHydrated'
>;

/**
 * Parameters for the addProjectWithDocuments method
 * Useful for type-safe parameter passing
 */
export interface AddProjectWithDocumentsParams {
  project: Project;
  files: File[];
  categories: DocumentCategory[];
}

/**
 * Return type for project creation methods
 */
export type ProjectCreationResult = Project | undefined;

/**
 * Type guard to check if a value is a valid Project
 */
export function isProject(value: any): value is Project {
  return (
    value &&
    typeof value === 'object' &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.initiatorId === 'string' &&
    typeof value.stage === 'string' &&
    value.dao &&
    typeof value.dao === 'object'
  );
}

/**
 * Type guard to check if a value is a valid ProjectCreationResult
 */
export function isProjectCreationResult(value: any): value is ProjectCreationResult {
  return value === undefined || isProject(value);
}