/**
 * Shared by the /dao/[id] characterization (old path) and per-view (PER_VIEW_DATA, perf/adr/0002 step 3) tests:
 * an in-memory API, stubs for the role views, and store resets.
 */
import type { Project } from '@/lib/types';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { detailBackend, project } from './dao-page.fake-api';

export { detailBackend, detailProject } from './dao-page.fake-api';

/** A role view: shows which view got which project, and performs a stage change like the real views do. */
export function viewStubModule(name: string) {
  return {
    default: ({ project }: { project: Project }) => (
      <section>
        <span data-testid="view">{`${name} view: ${project.id} ${project.stage}`}</span>
        <button onClick={() => useProjectStore.getState().updateProject({ ...project, stage: 'VALIDATION_CE' })}>
          act
        </button>
      </section>
    ),
  };
}

export function resetDetailStores(role: string) {
  detailBackend.routeId = 'p1';
  detailBackend.projects = [project('p1'), project('p2', { name: 'Autre projet' })];
  detailBackend.scope = undefined;
  detailBackend.patches = [];
  detailBackend.gets = [];
  detailBackend.hold = {};
  detailBackend.fail = new Set();
  useAuthStore.setState({ user: { id: 'u1', name: 'Test', email: 't@sigao.test', role } as never });
  useProjectStore.setState({
    projects: [],
    detail: null,
    _detailRequestedId: null,
    _hydrated: false,
    _summaryHydrated: false,
    _recentHistoryHydrated: false,
    _projectsForKpisHydrated: false,
  });
}
