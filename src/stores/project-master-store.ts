import { useEffect, useState } from 'react';
import { create } from 'zustand';
import type { ProjectMaster, ProjectMasterOption } from '@/models/project-master';
import { getProjectMaster, getProjectMasterOptions } from '@/lib/data';
import { mutateApi } from '@/lib/api';
import { unwrap } from '@/lib/api-error';
import { logger } from '@/lib/logger';

/**
 * The projects of the user's scope as the pickers read them (ProjectMasterOption): loaded by the pages that pick or
 * filter by a project (useProjectMasterOptions), not at session start-up any more. A page showing one project in full
 * reads it with getProjectMaster.
 */
interface ProjectMasterState {
  projectMasters: ProjectMasterOption[];
  // `preloaded` lets the batched session start-up hand in data it already fetched (perf/adr/0001)
  fetchProjectMasters: (preloaded?: Promise<ProjectMasterOption[]>) => Promise<void>;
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
      const projectMasters = await (preloaded ?? getProjectMasterOptions());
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
      oneProject.delete(id);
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
  reset: () => {
    oneProject.clear();
    set(initialState);
  },
}));

/** One project in full, for its page and the DAO's « Projet associé »: read once per id, until a write */
const oneProject = new Map<string, Promise<ProjectMaster>>();
export function useProjectMaster(id: string | null | undefined): {
  projectMaster: ProjectMaster | null;
  /** The request ended without it (not found, out of scope, network) */
  failed: boolean;
} {
  const [state, setState] = useState<{ id?: string; projectMaster: ProjectMaster | null; failed: boolean }>({
    projectMaster: null,
    failed: false,
  });
  useEffect(() => {
    if (!id) return;
    let live = true;
    let request = oneProject.get(id);
    if (!request) {
      request = getProjectMaster(id);
      oneProject.set(id, request);
      request.catch(() => oneProject.delete(id)); // a failure is not remembered: the next visit asks again
    }
    request
      .then(projectMaster => live && setState({ id, projectMaster, failed: false }))
      .catch(() => live && setState({ id, projectMaster: null, failed: true }));
    return () => {
      live = false;
    };
  }, [id]);
  // an answer for another id (the page moved on) is not this one's
  return state.id === id ? state : { projectMaster: null, failed: false };
}

/** The projects for a picker or filter on this page: loads them once per session (fetchProjectMasters skips a loaded store) */
export function useProjectMasterOptions() {
  useEffect(() => {
    void useProjectMasterStore.getState().fetchProjectMasters();
  }, []);
  return useProjectMasterStore();
}
