import { create } from 'zustand';
import type { ProjectMaster } from '@/models/project-master';
import { getApiBaseUrl } from '@/lib/api-config';
import { getProjectMasters } from '@/lib/data';
import { useAuthStore } from './auth-store';
import { fetchFromApi } from '@/lib/api';

const API_URL = getApiBaseUrl();

interface ProjectMasterState {
  projectMasters: ProjectMaster[];
  fetchProjectMasters: () => Promise<void>;
  addProjectMaster: (newProjectMasterData: Omit<ProjectMaster, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateProjectMaster: (id: string, updates: Partial<Omit<ProjectMaster, 'id'>>) => Promise<void>;
  deleteProjectMaster: (id: string) => Promise<void>;
  reset: () => void;
  _hydrated: boolean;
  _loading: boolean;
}

const initialState = {
  projectMasters: [],
  _hydrated: false,
  _loading: false,
};

export const useProjectMasterStore = create<ProjectMasterState>((set, get) => ({
  ...initialState,
  fetchProjectMasters: async () => {
    if(get()._hydrated) return;
    
    set({ _loading: true });
    
    try {
      const projectMasters = await getProjectMasters();
      if(Array.isArray(projectMasters)) {
        set({ projectMasters, _hydrated: true, _loading: false });
      }
    } catch (error) {
      console.error("Error in fetchProjectMasters:", error);
      
      set({
        _loading: false,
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
      await fetchFromApi(`${API_URL}/projectMasters`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(newProjectMaster),
      });
      set({ _hydrated: false }); // Force re-fetch on next access
      await get().fetchProjectMasters();
    } catch (error) {
      console.error(error);
      return undefined;
    }
  },
  updateProjectMaster: async (id, updates) => {
    try {
      const { token } = useAuthStore.getState();
      await fetchFromApi(`${API_URL}/projectMasters/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ ...updates, updatedAt: new Date() }),
      });
      set({ _hydrated: false }); // Force re-fetch on next access
      await get().fetchProjectMasters();
    } catch (error) {
      console.error(error);
    }
  },
  deleteProjectMaster: async (id) => {
    try {
      const { token } = useAuthStore.getState();
      await fetchFromApi(`${API_URL}/projectMasters/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      set(state => ({
        projectMasters: state.projectMasters.filter(pm => pm.id !== id)
      }));
    } catch (error) {
      console.error(error);
    }
  },
  reset: () => set(initialState),
}));