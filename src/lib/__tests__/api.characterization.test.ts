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
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));
const redirect = vi.fn((url: string) => {
  throw Object.assign(new Error(`NEXT_REDIRECT ${url}`), { digest: `NEXT_REDIRECT;${url}` });
});
vi.mock('next/navigation', () => ({ redirect: (url: string) => redirect(url) }));

import { fetchFromApi } from '@/lib/api';
import { getProjectInScope } from '@/lib/data';
import { getFromBrowser } from '@/lib/browser-api';

const NOW = new Date('2026-04-15T10:00:00.000Z');
const jwt = (exp?: number) => `h.${btoa(JSON.stringify(exp === undefined ? {} : { exp }))}.s`;
const valid = jwt(NOW.getTime() / 1000 + 3600);

let fetchMock: ReturnType<typeof vi.fn>;
function answer(status: number, body = '', statusText = '') {
  fetchMock.mockResolvedValueOnce(new Response(body || null, { status, statusText }));
}
const request = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return {
    url,
    method: init.method ?? 'GET',
    headers: Object.fromEntries(new Headers(init.headers).entries()),
    body: init.body,
    cache: init.cache,
  };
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
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the request', () => {
  it('goes to <base>/<path>, JSON content type, bearer token from the cookie, options passed through', async () => {
    cookieJar.set('token', valid);
    answer(200, '{"ok":true}');
    expect(
      await fetchFromApi('projects/p1', {
        method: 'PATCH',
        body: '{"a":1}',
        cache: 'no-store',
        headers: { 'X-Extra': '1' },
      })
    ).toEqual({ ok: true });
    expect(request()).toEqual({
      url: '/api/projects/p1',
      method: 'PATCH',
      body: '{"a":1}',
      cache: 'no-store',
      headers: {
        authorization: `Bearer ${valid}`,
        'content-type': 'application/json',
        'x-extra': '1',
        // each call carries its own correlation id to the API, which logs it on every event of the request
        'x-correlation-id': expect.stringMatching(/^[A-Za-z0-9._:-]{8,64}$/),
      },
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

describe('failures keep their status (B12: they used to all become one generic network error)', () => {
  const failure = async (status: number, body = '{"message":"nope"}') => {
    answer(status, body, 'Status');
    return (await fetchFromApi('projects/p1').catch(e => e)) as Error & { status?: number; response?: unknown };
  };

  it.each([
    [401, 'Authentication required for projects/p1 (401)'],
    [404, 'Resource not found: projects/p1 (404)'],
    [409, 'Request failed with status 409'],
    [500, 'Request failed with status 500'],
    [503, 'Request failed with status 503'],
  ])('HTTP %i: its own message and status', async (status, message) => {
    const error = await failure(status);
    expect({ message: error.message, status: error.status, response: error.response }).toEqual({
      message,
      status,
      response: undefined,
    });
  });

  it('HTTP 403 carries the parsed body (ownership errors), JSON or not', async () => {
    const json = await failure(403);
    expect({ message: json.message, status: json.status, response: json.response }).toEqual({
      message: 'Access forbidden for projects/p1 (403)',
      status: 403,
      response: { status: 403, data: { message: 'nope' } },
    });
    const text = await failure(403, 'plain refusal');
    expect(text.response).toEqual({ status: 403, data: { message: 'plain refusal' } });
  });

  it('a 401 dispatches the auth-error window event first', async () => {
    const events: unknown[] = [];
    const listener = (e: Event) => events.push((e as CustomEvent).detail);
    window.addEventListener('auth-error', listener);
    answer(401);
    await fetchFromApi('users/me').catch(() => undefined);
    window.removeEventListener('auth-error', listener);
    expect(events).toEqual([{ status: 401, path: 'users/me' }]);
  });

  it('logs the API error with its status, path and body, and nothing about the network', async () => {
    answer(404, 'gone', 'Not Found');
    await fetchFromApi('projects/zz').catch(() => undefined);
    // A 4xx is the API's normal refusal: a warning, with the correlation id sent to the API
    const warned = (console.warn as unknown as ReturnType<typeof vi.fn>).mock.calls;
    expect(warned).toHaveLength(1);
    expect(warned[0][0]).toBe('API error response');
    expect(warned[0][1]).toMatchObject({ path: 'projects/zz', correlationId: expect.any(String) });
    expect(warned[0][2]).toEqual({ status: 404, errorBody: 'gone' });
    expect((console.error as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
  });

  it('a rejected fetch is the generic network error, without a status', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(fetchFromApi('projects')).rejects.toThrow(
      'A network error occurred. Please check the backend connection.'
    );
  });
});

describe('getFromBrowser: the same errors as fetchFromApi, from the /api rewrite', () => {
  it('reads /api/<path> with the session cookie, no cache', async () => {
    answer(200, '{"id":"p1"}');
    expect(await getFromBrowser('projects/p1/full')).toEqual({ id: 'p1' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect([url, init.cache, init.credentials]).toEqual(['/api/projects/p1/full', 'no-store', 'same-origin']);
  });

  it.each([
    [401, 'Authentication required for x (401)'],
    [403, 'Access forbidden for x (403)'],
    [404, 'Resource not found: x (404)'],
    [500, 'Request failed with status 500'],
  ])('HTTP %i: %s, with the status', async (status, message) => {
    answer(status, '{"message":"refus"}');
    const error = (await getFromBrowser('x').catch(e => e)) as Error & {
      status?: number;
      response: { data: unknown };
    };
    expect([error.message, error.status]).toEqual([message, status]);
    if (status === 403) expect(error.response.data).toEqual({ message: 'refus' });
  });

  it('a 401 ends the session (auth-error), a lost connection is the network error', async () => {
    const listener = vi.fn();
    window.addEventListener('auth-error', listener);
    answer(401);
    await getFromBrowser('x').catch(() => {});
    window.removeEventListener('auth-error', listener);
    expect(listener).toHaveBeenCalledTimes(1);
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(getFromBrowser('x')).rejects.toThrow('A network error occurred. Please check the backend connection.');
  });
});

describe('getProjectInScope (the dossier page): 403 and 404 as values', () => {
  it.each([
    [403, { status: 403 }],
    [404, { status: 404 }],
  ])('HTTP %i is reported as a status, not thrown', async (status, expected) => {
    answer(status, '{"message":"x"}');
    expect(await getProjectInScope('p1')).toEqual(expected);
  });

  it('a project is returned as {project}; any other failure still throws', async () => {
    answer(200, '{"id":"p1"}');
    expect(await getProjectInScope('p1')).toEqual({ project: { id: 'p1' } });
    answer(500);
    await expect(getProjectInScope('p1')).rejects.toThrow('Request failed with status 500');
  });
});
