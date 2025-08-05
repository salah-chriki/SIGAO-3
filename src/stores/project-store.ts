import { Project } from '@/models/project';
import { create } from 'zustand';
import { getApiBaseUrl } from '@/lib/api-config';

const API_URL = getApiBaseUrl();

interface ProjectState {
  projects: Project[];
  fetchProjects: () => Promise<void>;
  updateProject: (project: Project) => Promise<void>;
  addProject: (project: Project) => Promise<Project | undefined>;
  reset: () => void;
}

const initialState = {
  projects: [],
};

export const useProjectStore = create<ProjectState>((set, get) => ({
  ...initialState,
  fetchProjects: async () => {
    try {
      const response = await fetch(`${API_URL}/projects`);
      if (!response.ok) {
        throw new Error(`Failed to fetch projects: ${response.statusText}`);
      }
      const projects = await response.json();
      if(Array.isArray(projects)) {
        set({ projects });
      }
    } catch (error) {
      console.error("Error in fetchProjects:", error);
    }
  },
  updateProject: async (project) => {
    try {
      const response = await fetch(`${API_URL}/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      if (!response.ok) {
        throw new Error('Failed to update project');
      }
      await get().fetchProjects(); // Re-fetch to ensure consistency
    } catch (error) {
      console.error(error);
    }
  },
  addProject: async (project) => {
    try {
      const response = await fetch(`${API_URL}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      if (!response.ok) {
        throw new Error('Failed to add project');
      }
      const savedProject = await response.json();
      await get().fetchProjects(); // Re-fetch
      return savedProject;
    } catch (error) {
      console.error(error);
      return undefined;
    }
  },
  reset: () => set(initialState),
}));
