// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as login } from '../login/route';
import { POST as logout } from '../logout/route';
import { proxy } from '@/proxy';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const REAL = `${b64({ alg: 'HS256' })}.${b64({ exp })}.real-signature`;

const request = (url: string, init: RequestInit & { headers?: Record<string, string> } = {}) =>
  new NextRequest(url, init as never);

describe('login route', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ token: REAL, user: { id: 'u1', role: 'Admin' }, expiresAt: new Date(exp * 1000).toISOString() })
      )
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the JWT in an HttpOnly SameSite=Strict cookie and out of the response body', async () => {
    const response = await login(request('http://app.test/api/auth/login', { method: 'POST', body: '{}' }));
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain('real-signature');
    expect(body.user.id).toBe('u1');
    const cookie = response.headers.get('set-cookie')!;
    expect(cookie).toContain(`token=${REAL}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=strict/i);
    expect(cookie).not.toMatch(/;\s*Secure/i); // plain http in this request
  });

  it('marks the cookie Secure behind https', async () => {
    const response = await login(
      request('http://app.test/api/auth/login', {
        method: 'POST',
        body: '{}',
        headers: { 'x-forwarded-proto': 'https' },
      })
    );
    expect(response.headers.get('set-cookie')).toMatch(/;\s*Secure/i);
  });

  it('passes a refusal through and sets no cookie', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ message: 'Invalid email or password' }, { status: 401 }))
    );
    const response = await login(request('http://app.test/api/auth/login', { method: 'POST', body: '{}' }));
    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
  });
});

describe('logout route', () => {
  afterEach(() => vi.unstubAllGlobals());
  const signOut = (cookie?: string) =>
    logout(request('http://app.test/api/auth/logout', { method: 'POST', headers: cookie ? { cookie } : {} }));

  it('expires the cookie', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({}))
    );
    const cookie = (await signOut(`token=${REAL}`)).headers.get('set-cookie')!;
    expect(cookie).toMatch(/token=;/);
    expect(cookie).toMatch(/Max-Age=0/i);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  // security audit 2026-11-14 (A14-04): the API ends the token's session, it does not live on until it expires
  it('ends the session on the API with the cookie token', async () => {
    const fetchMock = vi.fn(async () => Response.json({}));
    vi.stubGlobal('fetch', fetchMock);
    await signOut(`token=${REAL}`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/auth\/logout$/);
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${REAL}`);
  });

  it('still clears the cookie when the API is unreachable, and does not call it without a session', async () => {
    const failing = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    vi.stubGlobal('fetch', failing);
    expect((await signOut(`token=${REAL}`)).headers.get('set-cookie')).toMatch(/Max-Age=0/i);
    failing.mockClear();
    expect((await signOut()).headers.get('set-cookie')).toMatch(/Max-Age=0/i);
    expect(failing).not.toHaveBeenCalled();
  });
});

describe('proxy', () => {
  const forwarded = (req: NextRequest) => proxy(req).headers.get('x-middleware-request-authorization');

  it('replaces whatever Authorization the page sent with the cookie token', () => {
    const req = request('http://app.test/api/projects', {
      headers: { authorization: 'Bearer placeholder', cookie: `token=${REAL}` },
    });
    expect(forwarded(req)).toBe(`Bearer ${REAL}`);
  });

  it('drops a page-supplied Authorization when there is no session cookie', () => {
    const req = request('http://app.test/api/projects', { headers: { authorization: 'Bearer forged' } });
    expect(forwarded(req)).toBeNull();
  });

  // security audit R3-05: SameSite=Strict does not stop a sibling sub-domain from posting a form with the cookie
  it('refuses /api writes sent from another origin, before the cookie becomes a token', async () => {
    const forged = [
      { origin: 'https://other.app.test', host: 'app.test' },
      { origin: 'null', host: 'app.test' },
      { origin: 'https://app.test.evil.example', host: 'app.test' },
    ];
    for (const { origin, host } of forged) {
      const res = proxy(
        request('http://app.test/api/documents/upload', {
          method: 'POST',
          headers: { origin, host, cookie: `token=${REAL}` },
        })
      );
      expect(res.status).toBe(403);
      expect(res.headers.get('x-middleware-request-authorization')).toBeNull();
      expect((await res.json()).error.code).toBe('CROSS_SITE_REQUEST');
    }
    const sibling = proxy(
      request('http://app.test/api/projects/p1', {
        method: 'PATCH',
        headers: { 'sec-fetch-site': 'same-site', cookie: `token=${REAL}` },
      })
    );
    expect(sibling.status).toBe(403);
  });

  it('lets same-origin writes, reads from anywhere and calls without Origin through', () => {
    const sameOrigin = request('http://app.test/api/documents/upload', {
      method: 'POST',
      headers: {
        origin: 'http://app.test',
        host: 'app.test',
        'sec-fetch-site': 'same-origin',
        cookie: `token=${REAL}`,
      },
    });
    expect(forwarded(sameOrigin)).toBe(`Bearer ${REAL}`);
    // behind a reverse proxy the public host is in x-forwarded-host
    const proxied = request('http://localhost:3000/api/projects/p1', {
      method: 'PATCH',
      headers: {
        origin: 'https://sigao.onssa.example',
        host: 'localhost:3000',
        'x-forwarded-host': 'sigao.onssa.example',
        cookie: `token=${REAL}`,
      },
    });
    expect(forwarded(proxied)).toBe(`Bearer ${REAL}`);
    const read = request('http://app.test/api/projects', {
      headers: { origin: 'https://other.example', cookie: `token=${REAL}` },
    });
    expect(forwarded(read)).toBe(`Bearer ${REAL}`);
    const script = request('http://app.test/api/auth/logout', { method: 'POST', headers: { cookie: `token=${REAL}` } });
    expect(forwarded(script)).toBe(`Bearer ${REAL}`);
  });
});
