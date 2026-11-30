// @vitest-environment node
/**
 * Characterization of the document proxy route handlers in app/api/documents (cleanup hotspot #9): for each
 * handler and case, the request it forwards upstream (URL, method, headers, body) and the response it returns
 * (status, headers, body). These four files re-implement the same proxy with differences that are pinned here:
 * the token source (cookie `token`, cookie `auth-token`, Authorization header), the upstream-error shape, and
 * which headers pass through.
 *
 * Runs in the node environment: these handlers run on the server (getApiBaseUrl takes its server branch).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const cookieJar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));

import * as download from '../[documentId]/download/route';
import * as daoDocs from '../dao/[daoId]/route';
import * as upload from '../upload/route';
import * as replaceFile from '../[documentId]/replace-file/route';

type Upstream = { status: number; body?: string | null; headers?: Record<string, string> } | 'throw' | 'abort';
let upstream: Upstream;
let forwarded: { url: string; method: string; headers: Record<string, string>; body: unknown }[];

async function describeBody(body: unknown) {
  if (body instanceof FormData) {
    return Object.fromEntries(
      [...body.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : `File(${(v as File).name})`])
    );
  }
  return body ?? null;
}

beforeEach(() => {
  process.env.API_URL = 'http://backend.test/api';
  cookieJar.clear();
  forwarded = [];
  upstream = { status: 200, body: '{"ok":true}', headers: { 'content-type': 'application/json' } };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      forwarded.push({
        url,
        method: init.method ?? 'GET',
        headers: { ...(init.headers as Record<string, string>) },
        body: await describeBody(init.body),
      });
      if (upstream === 'throw') throw new TypeError('fetch failed');
      if (upstream === 'abort') throw Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
      return new Response(upstream.body ?? null, { status: upstream.status, headers: upstream.headers });
    })
  );
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function outcome(res: Response) {
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* keep text */
  }
  return { status: res.status, headers: Object.fromEntries(res.headers.entries()), body, forwarded };
}

// proxy.ts stamps every /api call with a correlation id; a fixed one keeps the snapshots stable
const req = (url: string, init: { method?: string; headers?: Record<string, string>; body?: BodyInit } = {}) =>
  new NextRequest(new URL(url, 'http://app.test'), {
    ...init,
    headers: { 'x-correlation-id': 'test-correlation-id', ...init.headers },
  } as never);

function form(fields: Record<string, string | File>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
}
const pdf = () => new File(['%PDF'], 'cps.pdf', { type: 'application/pdf' });

const UPSTREAMS: [string, Upstream][] = [
  ['200 JSON', { status: 200, body: '{"ok":true}', headers: { 'content-type': 'application/json' } }],
  [
    '200 file with download headers',
    {
      status: 200,
      body: 'BYTES',
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': 'attachment; filename="cps.pdf"',
        'content-length': '5',
        etag: '"e1"',
        'x-internal': 'secret',
      },
    },
  ],
  ['200 without content-type', { status: 200, body: 'BYTES' }],
  ['403 JSON', { status: 403, body: '{"message":"Accès refusé"}', headers: { 'content-type': 'application/json' } }],
  ['404 text', { status: 404, body: 'Not here' }],
  ['500 empty', { status: 500, body: null }],
  ['500 broken JSON', { status: 500, body: '{oops', headers: { 'content-type': 'application/json' } }],
  ['network failure', 'throw'],
  ['timeout', 'abort'],
];

describe('GET /api/documents/[documentId]/download', () => {
  it.each(UPSTREAMS)('upstream %s', async (_t, up) => {
    cookieJar.set('token', 'cookie-token');
    upstream = up;
    expect(
      await outcome(
        await download.GET(req('/api/documents/d 1/download'), { params: Promise.resolve({ documentId: 'd 1' }) })
      )
    ).toMatchSnapshot();
  });

  it.each([
    ['cookie token', () => cookieJar.set('token', 'cookie-token'), {}],
    ['Authorization header when there is no cookie', () => undefined, { authorization: 'Bearer header-token' }],
    [
      'cookie wins over the header',
      () => cookieJar.set('token', 'cookie-token'),
      { authorization: 'Bearer header-token' },
    ],
    ['no token at all (forwarded anyway)', () => undefined, {}],
    ['a non-Bearer header is ignored', () => undefined, { authorization: 'Basic abc' }],
  ])('token: %s', async (_t, setup, headers) => {
    setup();
    await download.GET(req('/api/documents/d1/download', { headers }), {
      params: Promise.resolve({ documentId: 'd1' }),
    });
    expect(forwarded[0].headers).toMatchSnapshot();
  });

  it.each(['', '   '])('an empty id (%j) is a 400 without a request', async id => {
    expect(
      await outcome(
        await download.GET(req('/api/documents/x/download'), { params: Promise.resolve({ documentId: id }) })
      )
    ).toMatchSnapshot();
  });

  describe('preview (the in-page viewer)', () => {
    const file = (headers: Record<string, string> = {}): Upstream => ({
      status: 200,
      body: 'BYTES',
      headers: { 'content-type': 'application/pdf', ...headers },
    });

    it('forwards ?preview=true to the API and sends no Content-Disposition, even one the API added', async () => {
      cookieJar.set('token', 'cookie-token');
      upstream = file({ 'content-disposition': 'attachment; filename="cps.pdf"' });
      const res = await download.GET(req('/api/documents/d1/download?preview=true'), {
        params: Promise.resolve({ documentId: 'd1' }),
      });
      expect(forwarded[0].url).toBe('http://backend.test/api/documents/d1/download?preview=true');
      expect(res.headers.has('content-disposition')).toBe(false);
      expect(await res.text()).toBe('BYTES');
    });

    it('a plain download keeps the attachment and does not ask for the preview', async () => {
      upstream = file();
      const res = await download.GET(req('/api/documents/d1/download'), {
        params: Promise.resolve({ documentId: 'd1' }),
      });
      expect(forwarded[0].url).toBe('http://backend.test/api/documents/d1/download');
      expect(res.headers.get('content-disposition')).toBe('attachment; filename="document-d1"');
    });

    it('the synthesized file name cannot break out of its quotes', async () => {
      upstream = file();
      const res = await download.GET(req('/api/documents/x/download'), {
        params: Promise.resolve({ documentId: 'a"; filename=evil.html' }),
      });
      expect(res.headers.get('content-disposition')).toBe('attachment; filename="document-a___filename_evil.html"');
    });

    it("passes the API's sandbox CSP and no-store through, and adds them when the API sent none", async () => {
      upstream = file({
        'content-security-policy': "default-src 'none'; sandbox",
        'cache-control': 'private, no-store',
      });
      const passed = await download.GET(req('/api/documents/d1/download'), {
        params: Promise.resolve({ documentId: 'd1' }),
      });
      expect(passed.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
      expect(passed.headers.get('cache-control')).toBe('private, no-store');

      upstream = file();
      const added = await download.GET(req('/api/documents/d1/download'), {
        params: Promise.resolve({ documentId: 'd1' }),
      });
      expect(added.headers.get('content-security-policy')).toContain('sandbox');
      expect(added.headers.get('cache-control')).toBe('private, no-store');
    });

    it('the reader closing the preview aborts the upstream request', async () => {
      const client = new AbortController();
      let seen: AbortSignal | undefined;
      vi.mocked(fetch).mockImplementationOnce(async (_u, init) => {
        seen = init?.signal ?? undefined;
        return new Response('BYTES', { status: 200 });
      });
      await download.GET(
        new NextRequest(new URL('/api/documents/d1/download?preview=true', 'http://app.test'), {
          signal: client.signal,
        }),
        {
          params: Promise.resolve({ documentId: 'd1' }),
        }
      );
      expect(seen?.aborted).toBe(false);
      client.abort();
      expect(seen?.aborted).toBe(true);
    });
  });
});

describe('GET /api/documents/dao/[daoId]', () => {
  it.each(UPSTREAMS)('upstream %s', async (_t, up) => {
    cookieJar.set('token', 'cookie-token');
    upstream = up;
    expect(
      await outcome(await daoDocs.GET(req('/api/documents/dao/p1'), { params: Promise.resolve({ daoId: 'p1' }) }))
    ).toMatchSnapshot();
  });

  it('header token fallback, and no token', async () => {
    await daoDocs.GET(req('/api/documents/dao/p1', { headers: { authorization: 'Bearer header-token' } }), {
      params: Promise.resolve({ daoId: 'p1' }),
    });
    await daoDocs.GET(req('/api/documents/dao/p1'), { params: Promise.resolve({ daoId: 'p1' }) });
    expect(forwarded.map(f => f.headers)).toMatchSnapshot();
  });

  it('an empty id is a 400', async () => {
    expect(
      await outcome(await daoDocs.GET(req('/api/documents/dao/x'), { params: Promise.resolve({ daoId: '' }) }))
    ).toMatchSnapshot();
  });
});

describe('PATCH /api/documents/dao/[daoId]', () => {
  const patch = (body: string, headers: Record<string, string> = {}) =>
    daoDocs.PATCH(
      req('/api/documents/dao/p1', {
        method: 'PATCH',
        body,
        headers: { 'content-type': 'application/json', ...headers },
      }),
      { params: Promise.resolve({ daoId: 'p1' }) }
    );

  it.each(UPSTREAMS)('upstream %s', async (_t, up) => {
    cookieJar.set('token', 'cookie-token');
    upstream = up;
    expect(await outcome(await patch('{"documents":[{"id":"d1"}],"extra":1}'))).toMatchSnapshot();
  });

  it.each([
    ['documents not an array', '{"documents":{}}'],
    ['no documents key', '{}'],
    ['a body that is not JSON', 'nope'],
  ])('%s', async (_t, body) => {
    cookieJar.set('token', 'cookie-token');
    expect(await outcome(await patch(body))).toMatchSnapshot();
  });

  it('without any token: 401, nothing forwarded (unlike GET)', async () => {
    expect(await outcome(await patch('{"documents":[]}'))).toMatchSnapshot();
  });

  it('header token fallback', async () => {
    await patch('{"documents":[]}', { authorization: 'Bearer header-token' });
    expect(forwarded[0].headers).toMatchSnapshot();
  });
});

describe('POST /api/documents/upload', () => {
  const full = () => form({ File: pdf(), Name: 'CPS', Category: 'CPS', DaoId: 'p1' });
  const post = (body: FormData) => upload.POST(req('/api/documents/upload', { method: 'POST', body }));

  it.each(UPSTREAMS)('upstream %s', async (_t, up) => {
    cookieJar.set('token', 'cookie-token');
    upstream = up;
    expect(await outcome(await post(full()))).toMatchSnapshot();
  });

  it.each(['File', 'Name', 'Category', 'DaoId'])('missing %s: 400 without a request', async field => {
    cookieJar.set('token', 'cookie-token');
    const f = full();
    f.delete(field);
    expect(await outcome(await post(f))).toMatchSnapshot();
  });

  it('without the token cookie: 401 (the Authorization header is not consulted)', async () => {
    expect(
      await outcome(
        await upload.POST(
          req('/api/documents/upload', {
            method: 'POST',
            body: full(),
            headers: { authorization: 'Bearer header-token' },
          })
        )
      )
    ).toMatchSnapshot();
  });

  it('has no OPTIONS handler: a wildcard CORS preflight on a cookie-authenticated route served no same-origin caller', () => {
    expect('OPTIONS' in upload).toBe(false);
  });
});

describe('PUT /api/documents/[documentId]/replace-file', () => {
  const put = (body: FormData, headers: Record<string, string> = {}, id = 'd1') =>
    replaceFile.PUT(req(`/api/documents/${id}/replace-file`, { method: 'PUT', body, headers }), {
      params: Promise.resolve({ documentId: id }),
    });

  it.each(UPSTREAMS)('upstream %s', async (_t, up) => {
    cookieJar.set('auth-token', 'auth-cookie');
    upstream = up;
    expect(await outcome(await put(form({ File: pdf() })))).toMatchSnapshot();
  });

  it.each([
    ['the auth-token cookie', () => cookieJar.set('auth-token', 'auth-cookie'), {}],
    ['the Authorization header', () => undefined, { authorization: 'Bearer header-token' }],
    ['the `token` cookie the other routes use (B13: this was a 401)', () => cookieJar.set('token', 'cookie-token'), {}],
  ])('token from %s', async (_t, setup, headers) => {
    setup();
    expect(await outcome(await put(form({ File: pdf() }), headers))).toMatchSnapshot();
  });

  it('without a file: 400', async () => {
    cookieJar.set('auth-token', 'auth-cookie');
    expect(await outcome(await put(form({ Name: 'x' })))).toMatchSnapshot();
  });
});

describe('edges found by mutation testing', () => {
  it.each(['', '   '])('GET and PATCH dao documents with an empty id (%j): 400 without a request', async id => {
    cookieJar.set('token', 'cookie-token');
    const get = await outcome(
      await daoDocs.GET(req('/api/documents/dao/x'), { params: Promise.resolve({ daoId: id }) })
    );
    const patch = await outcome(
      await daoDocs.PATCH(req('/api/documents/dao/x', { method: 'PATCH', body: '{"documents":[]}' }), {
        params: Promise.resolve({ daoId: id }),
      })
    );
    expect({ get, patch }).toMatchSnapshot();
  });

  it('GET and PATCH dao documents: the cookie wins over the Authorization header', async () => {
    cookieJar.set('token', 'cookie-token');
    const headers = { authorization: 'Bearer header-token' };
    await daoDocs.GET(req('/api/documents/dao/p1', { headers }), { params: Promise.resolve({ daoId: 'p1' }) });
    await daoDocs.PATCH(req('/api/documents/dao/p1', { method: 'PATCH', body: '{"documents":[]}', headers }), {
      params: Promise.resolve({ daoId: 'p1' }),
    });
    expect(forwarded.map(f => f.headers.Authorization)).toMatchSnapshot();
  });

  it.each([
    [
      'download',
      () => download.GET(req('/api/documents/d1/download'), { params: Promise.resolve({ documentId: 'd1' }) }),
    ],
    ['dao GET', () => daoDocs.GET(req('/api/documents/dao/p1'), { params: Promise.resolve({ daoId: 'p1' }) })],
    [
      'dao PATCH',
      () =>
        daoDocs.PATCH(req('/api/documents/dao/p1', { method: 'PATCH', body: '{"documents":[]}' }), {
          params: Promise.resolve({ daoId: 'p1' }),
        }),
    ],
  ])('%s: the error message depends on what was thrown', async (_n, call) => {
    cookieJar.set('token', 'cookie-token');
    const seen: Record<string, unknown> = {};
    for (const [label, thrown] of [
      ['an Error mentioning fetch', new TypeError('fetch failed')],
      ['an Error mentioning JSON', new SyntaxError('Unexpected token in JSON')],
      ['another Error', new Error('disk on fire')],
      ['a name of AbortError', Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })],
      ['a name of TimeoutError', Object.assign(new Error('signal timed out'), { name: 'TimeoutError' })],
      ['something that is not an Error', 'boom'],
    ] as [string, unknown][]) {
      (fetch as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(thrown);
      const res = await call();
      seen[label] = { status: res.status, body: JSON.parse(await res.text()) };
    }
    expect(seen).toMatchSnapshot();
  });

  it('upload: a present but empty field is refused like a missing one', async () => {
    cookieJar.set('token', 'cookie-token');
    const seen: Record<string, unknown> = {};
    for (const field of ['Name', 'Category', 'DaoId']) {
      const f = form({ File: pdf(), Name: 'CPS', Category: 'CPS', DaoId: 'p1' });
      f.set(field, '');
      const res = await upload.POST(req('/api/documents/upload', { method: 'POST', body: f }));
      seen[`${field} empty`] = { status: res.status, body: await res.json(), forwarded: forwarded.length };
    }
    const noFile = form({ Name: 'CPS', Category: 'CPS', DaoId: 'p1' });
    noFile.append('File', '');
    const res = await upload.POST(req('/api/documents/upload', { method: 'POST', body: noFile }));
    seen['File empty'] = { status: res.status, body: await res.json(), forwarded: forwarded.length };
    expect(seen).toMatchSnapshot();
  });

  it('upload: an upstream that answers with an unparseable JSON body gets a generic message; text bodies are wrapped', async () => {
    cookieJar.set('token', 'cookie-token');
    const seen: Record<string, unknown> = {};
    for (const [label, up] of [
      ['201 JSON-typed but broken', { status: 201, body: '{oops', headers: { 'content-type': 'application/json' } }],
      ['500 JSON-typed but broken', { status: 500, body: '{oops', headers: { 'content-type': 'application/json' } }],
      ['200 text', { status: 200, body: 'fine', headers: { 'content-type': 'text/plain' } }],
      ['400 text', { status: 400, body: 'bad', headers: { 'content-type': 'text/plain' } }],
    ] as [string, Upstream][]) {
      upstream = up;
      seen[label] = await outcome(
        await upload.POST(
          req('/api/documents/upload', {
            method: 'POST',
            body: form({ File: pdf(), Name: 'CPS', Category: 'CPS', DaoId: 'p1' }),
          })
        )
      );
    }
    expect(seen).toMatchSnapshot();
  });

  it('replace-file: an empty id is a 400; a non-JSON upstream body is wrapped in a message', async () => {
    cookieJar.set('auth-token', 'auth-cookie');
    const empty = await outcome(
      await replaceFile.PUT(req('/api/documents/x/replace-file', { method: 'PUT', body: form({ File: pdf() }) }), {
        params: Promise.resolve({ documentId: '' }),
      })
    );
    upstream = { status: 200, body: 'not json', headers: { 'content-type': 'text/plain' } };
    const wrapped = await outcome(
      await replaceFile.PUT(req('/api/documents/d1/replace-file', { method: 'PUT', body: form({ File: pdf() }) }), {
        params: Promise.resolve({ documentId: 'd1' }),
      })
    );
    upstream = { status: 200, body: null };
    const emptyBody = await outcome(
      await replaceFile.PUT(req('/api/documents/d1/replace-file', { method: 'PUT', body: form({ File: pdf() }) }), {
        params: Promise.resolve({ documentId: 'd1' }),
      })
    );
    expect({ empty, wrapped, emptyBody }).toMatchSnapshot();
  });
});
