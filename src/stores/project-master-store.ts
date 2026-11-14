import { create } from 'zustand';
import type { ProjectMaster } from '@/models/project-master';
import { getProjectMasters } from '@/lib/data';
import { mutateApi } from '@/lib/api';
import { unwrap } from '@/lib/api-error';
import { logger } from '@/lib/logger';

interface ProjectMasterState {
  projectMasters: ProjectMaster[];
  // `preloaded` lets the batched session start-up hand in data it already fetched (perf/adr/0001)
  fetchProjectMasters: (preloaded?: Promise<ProjectMaster[]>) => Promise<void>;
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
  fetchProjectMasters: async preloaded => {
    if (get()._hydrated) return;

    set({ _loading: true });

    try {
      const projectMasters = await (preloaded ?? getProjectMasters());
      if (Array.isArray(projectMasters)) {
        set({ projectMasters, _hydrated: true, _loading: false });
      }
    } catch (error) {
      logger.error('Error in fetchProjectMasters:', error);

      set({
        _loading: false,
      });
    }
  },
  addProjectMaster: async newProjectMasterData => {
    try {
      unwrap(await mutateApi(`projectMasters`, { method: 'POST', body: JSON.stringify(newProjectMasterData) }));
      set({ _hydrated: false }); // Force re-fetch on next access
      await get().fetchProjectMasters();
    } catch (error) {
      logger.error(error);
      throw error;
    }
  },
  updateProjectMaster: async (id, updates) => {
    try {
      unwrap(
        await mutateApi(`projectMasters/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...updates, updatedAt: new Date() }),
        })
      );
      set({ _hydrated: false }); // Force re-fetch on next access
      await get().fetchProjectMasters();
    } catch (error) {
      // re-thrown: the dialog said "Projet mis à jour" when the save had failed
      logger.error(error);
      throw error;
    }
  },
  deleteProjectMaster: async id => {
    try {
      unwrap(await mutateApi(`projectMasters/${id}`, { method: 'DELETE' }));
      set(state => ({
        projectMasters: state.projectMasters.filter(pm => pm.id !== id),
      }));
    } catch (error) {
      logger.error(error);
      throw error;
    }
  },
  reset: () => set(initialState),
}));
