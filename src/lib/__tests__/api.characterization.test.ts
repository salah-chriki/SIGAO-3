/**
 * Characterization of fetchFromApi (lib/api.ts), the Server Action every store goes through (cleanup hotspot #9).
 * Pins the request it builds and, above all, what callers receive on failure: today every non-OK status is
 * re-thrown as the same generic network error (the status-specific errors are thrown inside the try and caught
 * by its own catch). That is logged as a suspected bug (BUGS-FOUND B12); it is pinned here, not fixed.
 *
 * jsdom defines `window`, so getApiBaseUrl() answers '/api' (the client branch) in these tests.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cookieJar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined) }),
}));
const redirect = vi.fn((url: string) => { throw Object.assign(new Error(`NEXT_REDIRECT ${url}`), { digest: `NEXT_REDIRECT;${url}` }); });
vi.mock('next/navigation', () => ({ redirect: (url: string) => redirect(url) }));

import { fetchFromApi } from '@/lib/api';

const NOW = new Date('2026-04-15T10:00:00.000Z');
const jwt = (exp?: number) => `h.${btoa(JSON.stringify(exp === undefined ? {} : { exp }))}.s`;
const valid = jwt(NOW.getTime() / 1000 + 3600);

let fetchMock: ReturnType<typeof vi.fn>;
function answer(status: number, body = '', statusText = '') {
  fetchMock.mockResolvedValueOnce(new Response(body || null, { status, statusText }));
}
const request = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, method: init.method ?? 'GET', headers: Object.fromEntries(new Headers(init.headers).entries()), body: init.body, cache: init.cache };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  cookieJar.clear();
  redirect.mockClear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the request', () => {
  it('goes to <base>/<path>, JSON content type, bearer token from the cookie, options passed through', async () => {
    cookieJar.set('token', valid);
    answer(200, '{"ok":true}');
    expect(await fetchFromApi('projects/p1', { method: 'PATCH', body: '{"a":1}', cache: 'no-store', headers: { 'X-Extra': '1' } })).toEqual({ ok: true });
    expect(request()).toEqual({
      url: '/api/projects/p1', method: 'PATCH', body: '{"a":1}', cache: 'no-store',
      headers: { authorization: `Bearer ${valid}`, 'content-type': 'application/json', 'x-extra': '1' },
    });
  });

  it('overrides a caller-supplied Content-Type (even for FormData)', async () => {
    answer(200, '{}');
    await fetchFromApi('upload', { method: 'POST', headers: { 'Content-Type': 'multipart/form-data' } });
    expect(request().headers['content-type']).toBe('application/json');
  });

  it('without a token cookie: no Authorization header', async () => {
    answer(200, '[]');
    await fetchFromApi('projects');
    expect(request().headers.authorization).toBeUndefined();
  });

  it.each([
    ['expired', jwt(NOW.getTime() / 1000 - 1)],
    ['expiring this very second', jwt(NOW.getTime() / 1000)],
    ['without exp', jwt()],
    ['unparseable', 'not-a-jwt'],
  ])('a token that is %s redirects to /session-expired before any request', async (_t, token) => {
    cookieJar.set('token', token);
    await expect(fetchFromApi('projects')).rejects.toThrow('NEXT_REDIRECT /session-expired');
    expect(redirect).toHaveBeenCalledWith('/session-expired');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('the response', () => {
  it('parses a JSON body', async () => {
    answer(200, '[{"id":"p1"}]');
    expect(await fetchFromApi('projects')).toEqual([{ id: 'p1' }]);
  });

  it('an empty body (204, or 200 with nothing) gives {}', async () => {
    answer(204);
    expect(await fetchFromApi('projects/p1', { method: 'DELETE' })).toEqual({});
    answer(200, '');
    expect(await fetchFromApi('x')).toEqual({});
  });

  it('a non-JSON 200 body is re-thrown as the generic network error', async () => {
    answer(200, 'plain text');
    await expect(fetchFromApi('x')).rejects.toThrow('A network error occurred. Please check the backend connection.');
  });
});

describe('failures: every one surfaces as the same generic error, without a status', () => {
  it.each([401, 403, 404, 409, 500, 503])('HTTP %i', async (status) => {
    answer(status, '{"message":"nope"}', 'Status');
    const error = (await fetchFromApi('projects/p1').catch(e => e)) as Error & { status?: number; response?: unknown };
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('A network error occurred. Please check the backend connection.');
    expect(error.status).toBeUndefined();
    expect(error.response).toBeUndefined();
  });

  it('a 401 still dispatches the auth-error window event first', async () => {
    const events: unknown[] = [];
    const listener = (e: Event) => events.push((e as CustomEvent).detail);
    window.addEventListener('auth-error', listener);
    answer(401);
    await fetchFromApi('users/me').catch(() => undefined);
    window.removeEventListener('auth-error', listener);
    expect(events).toEqual([{ status: 401, path: 'users/me' }]);
  });

  it('logs the API error (status, path, body) and then the network error', async () => {
    answer(404, 'gone', 'Not Found');
    await fetchFromApi('projects/zz').catch(() => undefined);
    const logged = (console.error as unknown as ReturnType<typeof vi.fn>).mock.calls.map(c => c[0]);
    expect(logged).toEqual(['API Error: 404 Not Found', 'Network error fetching from API:']);
  });

  it('a rejected fetch gives the same generic error', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(fetchFromApi('projects')).rejects.toThrow('A network error occurred. Please check the backend connection.');
  });
});
