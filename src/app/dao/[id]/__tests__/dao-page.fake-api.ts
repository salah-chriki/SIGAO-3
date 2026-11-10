import { withMutateApi } from '@/test/characterization/with-mutate-api';
/**
 * The API as the /dao/[id] page sees it, in memory. Imports nothing from the app: `vi.mock('@/lib/api')` loads it,
 * and the stores import '@/lib/api' themselves.
 */
import { vi } from 'vitest';
import type { Project } from '@/lib/types';

export function project(id: string, overrides: Partial<Project> = {}): Project {
  return {
    id,
    name: 'Nettoyage des chambres froides',
    stage: 'VALIDATION_SM',
    directionId: 'dir-a',
    divisionId: 'div-a',
    initiatorId: 'st1',
    projectMasterId: null,
    dao: {
      id: `dao-${id}`,
      title: 'DAO nettoyage',
      reference: '12/2026',
      stage: 'VALIDATION_SM',
      lots: [],
      revisions: [],
    },
    markets: [],
    history: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  } as unknown as Project;
}

export const detailBackend = {
  routeId: 'p1',
  projects: [] as Project[],
  /** ids the user may see; undefined = all */
  scope: undefined as string[] | undefined,
  patches: [] as { id: string; stage: string }[],
  gets: [] as string[],
  /** GETs answered only once this promise resolves */
  hold: {} as Record<string, Promise<void>>,
  /** GETs that fail like a network or server error */
  fail: new Set<string>(),
};

export function detailProject() {
  return detailBackend.projects[0];
}

function httpError(status: number, path: string) {
  const error = new Error(status === 403 ? `Access forbidden for ${path} (403)` : `Resource not found: ${path} (404)`);
  (error as Error & { status: number }).status = status;
  return error;
}

/** The API as the page sees it: GET /projects, GET /projects/{id}/full, PATCH /projects/{id}. */
export async function fakeApi(path: string, options: RequestInit = {}) {
  const visible = detailBackend.projects.filter(
    p => !detailBackend.scope || detailBackend.scope.includes(String(p.id))
  );
  if (options.method === 'PATCH') {
    const body = JSON.parse(String(options.body)) as { id: string; stage: string };
    detailBackend.patches.push({ id: body.id, stage: body.stage });
    detailBackend.projects = detailBackend.projects.map(p =>
      p.id === body.id ? ({ ...p, stage: body.stage } as Project) : p
    );
    return {};
  }
  detailBackend.gets.push(path);
  await detailBackend.hold[path];
  if (detailBackend.fail.has(path)) throw new Error('Request failed with status 500');
  if (path === 'projects') return structuredClone(visible);
  const full = /^projects\/([^/]+)\/full$/.exec(path);
  if (full) {
    const found = detailBackend.projects.find(p => p.id === full[1]);
    if (!found) throw httpError(404, path);
    if (!visible.includes(found)) throw httpError(403, path);
    return structuredClone(found);
  }
  throw httpError(404, path);
}

export function apiMock() {
  return withMutateApi({ fetchFromApi: vi.fn(fakeApi) });
}
