import { Project, ProjectAdminSummary, transformAndValidateProjectAdminSummaryArray, ProjectKpis, HistoryEvent } from '@/models/project';
import { create } from 'zustand';
import { getApiBaseUrl } from '@/lib/api-config';
import { getProjects, getProjectsSummary, getProjectsForKpis, getRecentHistory } from '@/lib/data';
import { useAuthStore } from './auth-store';

const API_URL = getApiBaseUrl();


interface ProjectState {
  projects: Project[];
  summaryProjects: ProjectAdminSummary[];
  projectsForKpis: ProjectKpis[];
  recentHistory: HistoryEvent[];
  fetchProjects: () => Promise<void>;
  fetchSummary: () => Promise<void>;
  fetchProjectsForKpis: () => Promise<void>;
  fetchRecentHistory: () => Promise<void>;
  updateProject: (project: Project) => Promise<void>;
  addProject: (project: Project) => Promise<Project | undefined>;
  reset: () => void;
  _hydrated: boolean;
  _summaryHydrated: boolean;
  _summaryLoading: boolean;
  _summaryError: string | null;
  _recentHistoryHydrated: boolean;
  _projectsForKpisHydrated: boolean;
}

const initialState: Pick<ProjectState, 'projects' | 'projectsForKpis' | 'summaryProjects' | 'recentHistory' | '_hydrated' | '_summaryHydrated' | '_summaryLoading' | '_summaryError' | '_recentHistoryHydrated' | '_projectsForKpisHydrated'> = {
  projects: [] as Project[],
  summaryProjects: [] as ProjectAdminSummary[],
  projectsForKpis: [],
  recentHistory: [],
  _hydrated: false,
  _summaryHydrated: false,
  _summaryLoading: false,
  _summaryError: null,
  _recentHistoryHydrated: false,
  _projectsForKpisHydrated: false,
};

export const useProjectStore = create<ProjectState>((set, get) => ({
  ...initialState,
  fetchRecentHistory: async () => {
    if (get()._recentHistoryHydrated) return;
    try {
      const recentHistory = await getRecentHistory();
      set({ recentHistory, _recentHistoryHydrated: true });
    } catch (error) {
      console.error("Error in fetchRecentHistory:", error);
    }
  },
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
  fetchSummary: async () => {
    if(get()._summaryHydrated) return;
    
    set({ _summaryLoading: true, _summaryError: null });
    
    try {
      const rawData = await getProjectsSummary();
      
      // Transform and validate the data
      const summaryProjects = transformAndValidateProjectAdminSummaryArray(rawData);
      
      set({
        summaryProjects,
        _summaryHydrated: true,
        _summaryLoading: false,
        _summaryError: null
      });
    } catch (error) {
      console.error("Error in fetchSummary:", error);
      
      let errorMessage = 'Une erreur inattendue est survenue';
      
      if (error instanceof Error) {
        if (error.message.includes('fetch')) {
          errorMessage = 'Impossible de se connecter au serveur. Vérifiez votre connexion internet.';
        } else if (error.message.includes('401') || error.message.includes('Unauthorized')) {
          errorMessage = 'Votre session a expiré. Veuillez vous reconnecter.';
        } else if (error.message.includes('403') || error.message.includes('Forbidden')) {
          errorMessage = 'Vous n\'avez pas les permissions nécessaires pour accéder à ces données.';
        } else if (error.message.includes('404') || error.message.includes('Not Found')) {
          errorMessage = 'Le service demandé n\'est pas disponible.';
        } else if (error.message.includes('500') || error.message.includes('Internal Server Error')) {
          errorMessage = 'Une erreur serveur est survenue. Veuillez réessayer plus tard.';
        } else {
          errorMessage = error.message;
        }
      }
      
      set({
        _summaryLoading: false,
        _summaryError: errorMessage
      });
    }
  },
  fetchProjectsForKpis: async () => {
    if(get()._projectsForKpisHydrated) return;
    try {
      const projectsForKpis = await getProjectsForKpis();
      if(Array.isArray(projectsForKpis)) {
        set({ projectsForKpis, _projectsForKpisHydrated: true });
      }
    } catch (error) {
      console.error("Error in fetchProjectsForKpis:", error);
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
      set({_hydrated: false, _summaryHydrated: false, _recentHistoryHydrated: false, _projectsForKpisHydrated: false}); // force re-fetch for all datasets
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
      set({_hydrated: false, _summaryHydrated: false, _recentHistoryHydrated: false, _projectsForKpisHydrated: false}); // force re-fetch for all datasets
      await get().fetchProjects();
      return savedProject;
    } catch (error) {
      console.error(error);
      return undefined;
    }
  },
  reset: () => set(initialState),
}));
