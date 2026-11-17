/**
 * Reads from the browser through the /api rewrite (next.config.ts; middleware.ts puts the session cookie's JWT on
 * them), not through server actions: Next.js runs a page's server actions one after the other, so every read of a
 * page waited behind the previous ones (the start-up datasets took ~1.5 s one by one, /daos showed its first row after
 * ~4 s, the dossier page read the dossier, then its journey). Writes stay server actions (mutateApi).
 *
 * Browser only: server code calls fetchFromApi (lib/api.ts). The errors are fetchFromApi's, word for word, so the
 * callers' handling is unchanged: a 401 ends the session (AuthErrorHandler) and says "(401)", a 403 carries the
 * server's reason in `response.data`, a 404 says "(404)", a lost connection is the same network error.
 */

export const NETWORK_ERROR = 'A network error occurred. Please check the backend connection.';

export async function getFromBrowser<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, { cache: 'no-store', credentials: 'same-origin' });
  } catch {
    throw new Error(NETWORK_ERROR);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent('auth-error', { detail: { status: 401, path } }));
      throw Object.assign(new Error(`Authentication required for ${path} (401)`), { status: 401 });
    }
    if (response.status === 403) {
      let data: unknown;
      try {
        data = JSON.parse(body);
      } catch {
        data = { message: body };
      }
      throw Object.assign(new Error(`Access forbidden for ${path} (403)`), {
        status: 403,
        response: { status: 403, data },
      });
    }
    if (response.status === 404) {
      throw Object.assign(new Error(`Resource not found: ${path} (404)`), { status: 404 });
    }
    throw Object.assign(new Error(`Request failed with status ${response.status}`), { status: response.status });
  }

  try {
    const text = await response.text();
    return (text ? JSON.parse(text) : {}) as T;
  } catch {
    throw new Error(NETWORK_ERROR);
  }
}
