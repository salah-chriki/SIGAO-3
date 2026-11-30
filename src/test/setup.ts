import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';

// React 19's development build renders about twice as slowly in jsdom as React 18 did: under the full suite's load
// a findBy/waitFor that waits for a fetch-and-render used to fit in the default 1 s and no longer always does
configure({ asyncUtilTimeout: 3000 });

// Mock browser APIs not available in jsdom
global.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
global.URL.revokeObjectURL = vi.fn();
// jsdom does not implement layout, so Element.scrollIntoView is missing; every browser has it (data-table pages,
// header skip link, dao/new field focus call it)
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView)
  Element.prototype.scrollIntoView = () => undefined;

/**
 * The browser's GETs through the /api rewrite (lib/browser-api getFromBrowser: every read of the app) reach the same
 * fake API as server actions: `fetchFromApi` from '@/lib/api', which tests mock. The module is taken once the test
 * file is loaded (beforeAll), so its vi.mock applies; importing it on each request sometimes gave the real one. The
 * fake's errors keep their status (an "(404)" message is a 404). A test that stubs fetch itself replaces this.
 */
let api: typeof import('@/lib/api') | null = null;
beforeAll(async () => {
  api = await import('@/lib/api');
});
const jsdomFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith('/api/') && (init?.method ?? 'GET').toUpperCase() === 'GET') {
    const { fetchFromApi } = api ?? (await import('@/lib/api'));
    try {
      const body = await fetchFromApi(url.slice('/api/'.length));
      return new Response(JSON.stringify(body ?? null), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    } catch (error) {
      const coded = /(?:\((\d{3})\)|status (\d{3}))$/.exec(String((error as Error)?.message ?? ''));
      const status = (error as { status?: number }).status ?? (coded ? Number(coded[1] ?? coded[2]) : undefined);
      // no HTTP status: the fake says the API could not be reached, which the browser sees as a failed fetch
      if (status === undefined) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify({ message: (error as Error)?.message ?? '' }), { status });
    }
  }
  if (!jsdomFetch) throw new Error(`fetch is not available in tests: ${url}`);
  return jsdomFetch(input, init);
}) as typeof fetch;
