/**
 * In-memory backend for characterization tests (cleanup Phase 3). Records every request the code under test
 * makes, through `fetchFromApi` (mocked `@/lib/api`) or a bare `fetch`. Imports nothing from the app, so
 * `vi.mock('@/lib/api', ...)` can load it while the stores import '@/lib/api' themselves.
 */
import { vi } from 'vitest';

export interface RecordedCall {
  via: 'fetchFromApi' | 'fetch';
  method: string;
  path: string;
  body?: unknown;
}

export const backend = {
  calls: [] as RecordedCall[],
  /** GET responses by path; unknown GETs answer [] */
  responses: {} as Record<string, unknown>,
  /** paths whose request rejects like a server error */
  fail: new Set<string>(),
  /** paths whose request rejects with this exact error (fetchFromApi's real failures carry no status: B12) */
  failWith: {} as Record<string, Error>,
  reset() {
    this.calls = [];
    this.responses = {};
    this.fail = new Set();
    this.failWith = {};
  },
  /** The bodies of PATCH /projects/{id}, in order */
  projectPatches(): Record<string, unknown>[] {
    return this.calls
      .filter(c => c.method === 'PATCH' && /^\/?projects\/[^/]+$/.test(c.path))
      .map(c => c.body as Record<string, unknown>);
  },
  /** Every call except the background reads (GETs) */
  writes(): RecordedCall[] {
    return this.calls.filter(c => c.method !== 'GET');
  },
};

function parseBody(body: unknown): unknown {
  if (typeof body !== 'string') return body instanceof FormData ? '[FormData]' : body;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

export async function fakeFetchFromApi(path: string, options: RequestInit = {}) {
  const method = (options.method ?? 'GET').toUpperCase();
  backend.calls.push({ via: 'fetchFromApi', method, path, body: parseBody(options.body) });
  if (backend.failWith[path]) throw backend.failWith[path];
  if (backend.fail.has(path)) throw Object.assign(new Error('Request failed with status 500'), { status: 500 });
  if (method !== 'GET') return backend.responses[`${method} ${path}`] ?? {};
  return structuredClone(backend.responses[path] ?? []);
}

export function apiMock() {
  // mutateApi answers with the outcome instead of throwing (lib/api.ts): same backend, failures as results
  const fakeMutateApi = async (path: string, options: RequestInit = {}) => {
    try {
      return { ok: true as const, data: await fakeFetchFromApi(path, options) };
    } catch (error) {
      const status = (error as { status?: number }).status ?? 0;
      return { ok: false as const, status, serverMessage: status ? (error as Error).message : '' };
    }
  };
  return { fetchFromApi: vi.fn(fakeFetchFromApi), mutateApi: vi.fn(fakeMutateApi) };
}

/** A `fetch` that records and answers from `backend.responses` (by pathname), never touching the network. */
export function installFetchStub() {
  const stub = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
      'http://app.test'
    );
    const path = url.pathname + url.search;
    const method = (init.method ?? 'GET').toUpperCase();
    backend.calls.push({ via: 'fetch', method, path, body: parseBody(init.body) });
    if (backend.fail.has(path)) return new Response('{"message":"boom"}', { status: 500 });
    const payload = method === 'GET' ? (backend.responses[path] ?? []) : {};
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', stub);
  return stub;
}
