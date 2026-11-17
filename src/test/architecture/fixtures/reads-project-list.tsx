/**
 * Not used by the app: per-view-data.arch.test.ts runs its detectors on this component, so they are proven to find a
 * read of the full project list now that no page reads it (/dao/new and /projects-cadres/[id] stopped, 2026-11-17).
 */
import { useEffect } from 'react';
import { useProjectStore } from '@/stores/project-store';

export function ReadsProjectList() {
  const { projects } = useProjectStore();
  useEffect(() => {
    void useProjectStore.getState().fetchProjects();
  }, []);
  return <p>{projects.length}</p>;
}
