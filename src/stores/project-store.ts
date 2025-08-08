import { Project, ProjectKpis } from '@/models/project';
import { create } from 'zustand';
import { getApiBaseUrl } from '@/lib/api-config';
import { getProjects, getProjectsForKpis } from '@/lib/data';
import { useAuthStore } from './auth-store';

const API_URL = getApiBaseUrl();

interface ProjectState {
  projects: Project[];
  projectsForKpis: ProjectKpis[];
  fetchProjects: () => Promise<void>;
  fetchProjectsForKpis: () => Promise<void>;
  updateProject: (project: Project) => Promise<void>;
  addProject: (project: Project) => Promise<Project | undefined>;
  reset: () => void;
  _hydrated: boolean;
}

const initialState = {
  projects: [],
  projectsForKpis: [],
  _hydrated: false,
};

export const useProjectStore = create<ProjectState>((set, get) => ({
  ...initialState,
  fetchProjects: async () => {
    if(get()._hydrated) return;
    try {
      const projects = await getProjects();
      if(Array.isArray(projects)) {
        set({ projects, _hydrated: true });
      }
    } catch (error) {
      console.error("Error in fetchProjects:", error);
    }
  },
  fetchProjectsForKpis: async () => {
    if(get()._hydrated) return;
    try {
      const projectsForKpis = await getProjectsForKpis();
      if(Array.isArray(projectsForKpis)) {
        set({ projectsForKpis, _hydrated: true });
      }
    } catch (error) {
      console.error("Error in fetchProjects:", error);
    }
  },
  updateProject: async (project) => {
    try {
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/projects/${project.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(project),
      });
      if (!response.ok) {
        throw new Error('Failed to update project');
      }
      set({_hydrated: false}); // force re-fetch
      await get().fetchProjects();
    } catch (error) {
      console.error(error);
    }
  },
  addProject: async (project) => {
    try {
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(project),
      });
      if (!response.ok) {
        throw new Error('Failed to add project');
      }
      const savedProject = await response.json();
      set({_hydrated: false}); // force re-fetch
      await get().fetchProjects();
      return savedProject;
    } catch (error) {
      console.error(error);
      return undefined;
    }
  },
  reset: () => set(initialState),
}));
