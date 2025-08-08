import { Project, ProjectAdminSummary, transformAndValidateProjectAdminSummaryArray, ProjectKpis, HistoryEvent } from '@/models/project';
import { create } from 'zustand';
import { getApiBaseUrl } from '@/lib/api-config';
import { getProjects, getProjectsAdminSummary, getProjectsForKpis, getRecentHistory } from '@/lib/data';
import { useAuthStore } from './auth-store';

const API_URL = getApiBaseUrl();


interface ProjectState {
  projects: Project[];
  adminSummaryProjects: ProjectAdminSummary[];
  projectsForKpis: ProjectKpis[];
  recentHistory: HistoryEvent[];
  fetchProjects: () => Promise<void>;
  fetchAdminSummary: () => Promise<void>;
  fetchProjectsForKpis: () => Promise<void>;
  fetchRecentHistory: () => Promise<void>;
  updateProject: (project: Project) => Promise<void>;
  addProject: (project: Project) => Promise<Project | undefined>;
  reset: () => void;
  _hydrated: boolean;
  _adminSummaryHydrated: boolean;
  _adminSummaryLoading: boolean;
  _adminSummaryError: string | null;
  _recentHistoryHydrated: boolean;
  _projectsForKpisHydrated: boolean;
}

const initialState: Pick<ProjectState, 'projects' | 'projectsForKpis' | 'adminSummaryProjects' | 'recentHistory' | '_hydrated' | '_adminSummaryHydrated' | '_adminSummaryLoading' | '_adminSummaryError' | '_recentHistoryHydrated' | '_projectsForKpisHydrated'> = {
  projects: [] as Project[],
  adminSummaryProjects: [] as ProjectAdminSummary[],
  projectsForKpis: [],
  recentHistory: [],
  _hydrated: false,
  _adminSummaryHydrated: false,
  _adminSummaryLoading: false,
  _adminSummaryError: null,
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
  fetchAdminSummary: async () => {
    if(get()._adminSummaryHydrated) return;
    
    set({ _adminSummaryLoading: true, _adminSummaryError: null });
    
    try {
      const rawData = await getProjectsAdminSummary();
      
      // Transform and validate the data
      const adminSummaryProjects = transformAndValidateProjectAdminSummaryArray(rawData);
      
      set({ 
        adminSummaryProjects, 
        _adminSummaryHydrated: true, 
        _adminSummaryLoading: false,
        _adminSummaryError: null
      });
    } catch (error) {
      console.error("Error in fetchAdminSummary:", error);
      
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
        _adminSummaryLoading: false, 
        _adminSummaryError: errorMessage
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
      set({_hydrated: false, _adminSummaryHydrated: false, _recentHistoryHydrated: false, _projectsForKpisHydrated: false}); // force re-fetch for all datasets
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
      set({_hydrated: false, _adminSummaryHydrated: false, _recentHistoryHydrated: false, _projectsForKpisHydrated: false}); // force re-fetch for all datasets
      await get().fetchProjects();
      return savedProject;
    } catch (error) {
      console.error(error);
      return undefined;
    }
  },
  reset: () => set(initialState),
}));
