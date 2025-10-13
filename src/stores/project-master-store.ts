import { create } from 'zustand';
import type { ProjectMaster } from '@/models/project-master';
import { getApiBaseUrl } from '@/lib/api-config';
import { getProjectMasters } from '@/lib/data';
import { useAuthStore } from './auth-store';

const API_URL = getApiBaseUrl();

interface ProjectMasterState {
  projectMasters: ProjectMaster[];
  fetchProjectMasters: () => Promise<void>;
  addProjectMaster: (newProjectMasterData: Omit<ProjectMaster, 'id' | 'createdAt' | 'updatedAt'>) => Promise<ProjectMaster | undefined>;
  updateProjectMaster: (id: string, updates: Partial<Omit<ProjectMaster, 'id'>>) => Promise<void>;
  deleteProjectMaster: (id: string) => Promise<void>;
  reset: () => void;
  _hydrated: boolean;
  _loading: boolean;
  _error: string | null;
}

const initialState = {
  projectMasters: [],
  _hydrated: false,
  _loading: false,
  _error: null,
};

export const useProjectMasterStore = create<ProjectMasterState>((set, get) => ({
  ...initialState,
  fetchProjectMasters: async () => {
    if(get()._hydrated) return;
    
    set({ _loading: true, _error: null });
    
    try {
      const projectMasters = await getProjectMasters();
      if(Array.isArray(projectMasters)) {
        set({ projectMasters, _hydrated: true, _loading: false, _error: null });
      }
    } catch (error) {
      console.error("Error in fetchProjectMasters:", error);
      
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
        _loading: false,
        _error: errorMessage
      });
    }
  },
  addProjectMaster: async (newProjectMasterData) => {
     try {
      const newProjectMaster = {
        ...newProjectMasterData,
        id: `pm-${Date.now()}`,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/projectMasters`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(newProjectMaster),
      });
      if (!response.ok) throw new Error('Failed to add project master');
      const savedProjectMaster = await response.json();
      set({ _hydrated: false }); // Force re-fetch on next access
      await get().fetchProjectMasters();
      return savedProjectMaster;
    } catch (error) {
      console.error(error);
      return undefined;
    }
  },
  updateProjectMaster: async (id, updates) => {
    try {
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/projectMasters/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ ...updates, updatedAt: new Date() }),
      });
      if (!response.ok) throw new Error('Failed to update project master');
      set({ _hydrated: false }); // Force re-fetch on next access
      await get().fetchProjectMasters();
    } catch (error) {
      console.error(error);
    }
  },
  deleteProjectMaster: async (id) => {
    try {
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/projectMasters/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (!response.ok) throw new Error('Failed to delete project master');
      set(state => ({
        projectMasters: state.projectMasters.filter(pm => pm.id !== id)
      }));
    } catch (error) {
      console.error(error);
    }
  },
  reset: () => set(initialState),
}));