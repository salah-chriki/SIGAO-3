// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../reset-password-with-token/route';

const TOKEN = 'reset-token-0123456789';
const PASSWORD = 'N3w-Passw0rd!';

const post = (body: unknown) =>
  POST(
    new Request('http://app.test/api/auth/reset-password-with-token', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );

/** Everything the route wrote to the console, flattened to one string */
const logged = () =>
  [console.log, console.info, console.warn, console.error]
    .flatMap(fn => (fn as unknown as ReturnType<typeof vi.fn>).mock.calls)
    .map(args => args.map(a => (a instanceof Error ? a.message : JSON.stringify(a))).join(' '))
    .join('\n');

describe('reset-password-with-token route', () => {
  beforeEach(() => {
    for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('forwards the token and password with the field names the API expects, and logs neither', async () => {
    const fetchMock = vi.fn(async () => Response.json({ message: 'ok' }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await post({ token: TOKEN, newPassword: PASSWORD });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: 'ok' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/auth\/reset-password-with-token$/);
    expect(JSON.parse(init.body as string)).toEqual({ token: TOKEN, NewPassword: PASSWORD });
    expect(logged()).not.toContain(TOKEN);
    expect(logged()).not.toContain(PASSWORD);
  });

  it.each([
    ['no token', { newPassword: PASSWORD }, 'Token is required'],
    ['a non-string token', { token: 1, newPassword: PASSWORD }, 'Token must be a string'],
    ['no password', { token: TOKEN }, 'New password is required'],
    ['a non-string password', { token: TOKEN, newPassword: 12345678 }, 'Password must be a string'],
    ['a short password', { token: TOKEN, newPassword: 'short' }, 'Password must be at least 8 characters long'],
  ])('refuses %s with 400 before calling the API', async (_, body, message) => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a body that is not JSON', async () => {
    const response = await post('not json');
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message: 'Invalid JSON in request body' });
  });

  it('passes on the first ASP.NET validation message with all of them, and logs none of the request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ errors: { NewPassword: ['Trop faible', 'Autre'], Token: ['Expiré'] } }, { status: 400 })
      )
    );
    const response = await post({ token: TOKEN, newPassword: PASSWORD });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      message: 'Trop faible',
      errors: { NewPassword: ['Trop faible', 'Autre'], Token: ['Expiré'] },
    });
    expect(logged()).not.toContain(PASSWORD);
  });

  it('passes on an API message, or the status text when the error body is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ message: 'Lien expiré' }, { status: 410 }))
    );
    let response = await post({ token: TOKEN, newPassword: PASSWORD });
    expect([response.status, await response.json()]).toEqual([410, { message: 'Lien expiré' }]);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('boom', { status: 502, statusText: 'Bad Gateway' }))
    );
    response = await post({ token: TOKEN, newPassword: PASSWORD });
    expect([response.status, await response.json()]).toEqual([502, { message: 'Bad Gateway' }]);
  });

  it('answers 500 when the API cannot be reached, without logging the request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('connect ECONNREFUSED');
      })
    );
    const response = await post({ token: TOKEN, newPassword: PASSWORD });
    expect(response.status).toBe(500);
    expect(logged()).not.toContain(PASSWORD);
    expect(logged()).not.toContain(TOKEN);
  });
});
