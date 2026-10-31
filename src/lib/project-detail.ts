'use server';

import { fetchFromApi } from './api';

// Generic instead of importing Project: lib/types and models/project lead back to the stores, so the store that
// calls this would close a new import cycle (.dependency-cruiser.cjs)
export type ProjectDetailResult<P> = { project: P } | { status: 403 | 404 };

/**
 * perf/adr/0002 step 3 (PER_VIEW_DATA): the detail page's project from GET /projects/{id}/full, the same ProjectDto
 * as its element of GET /projects. Runs on the server so 403 (out of scope) and 404 come back as values: in a
 * production build, errors thrown by a server action reach the client without their message.
 */
export async function getProjectInScope<P>(id: string): Promise<ProjectDetailResult<P>> {
  try {
    return { project: await fetchFromApi<P>(`projects/${encodeURIComponent(id)}/full`, { cache: 'no-store' }) };
  } catch (error) {
    if ((error as { status?: number }).status === 403) return { status: 403 };
    if (/\(404\)$/.test((error as Error).message ?? '')) return { status: 404 };
    throw error;
  }
}
