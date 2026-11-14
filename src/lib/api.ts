'use server';

import { cookies } from 'next/headers';
import { getApiBaseUrl } from './api-config';
import { isTokenExpired } from './auth-utils';
import { redirect } from 'next/navigation';
import { logger, newCorrelationId, CORRELATION_HEADER } from '@/lib/logger';

// How long a call to the API may take before it is given up: without a limit, an API that accepts the connection
// and never answers (a blocked query, a hung process) kept the page's spinner turning for ever. Lists can take a few
// seconds on the largest scopes; nothing legitimate takes a minute.
const API_TIMEOUT_MS = Number(process.env.API_TIMEOUT_MS) > 0 ? Number(process.env.API_TIMEOUT_MS) : 60_000;

/** The caller's own abort signal (when it gave one) combined with the time limit. */
function withTimeout(signal: AbortSignal | null | undefined): AbortSignal {
  const timeout = AbortSignal.timeout(API_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/**
 * A centralized fetch wrapper to handle API requests, including authentication.
 * This function should be used for all communication with the backend API.
 * It automatically retrieves the auth token from cookies and adds it to the request headers.
 *
 * @param path The API endpoint path (e.g., 'users', 'projects/1').
 * @param options Standard RequestInit options for the fetch call.
 * @returns The JSON response from the API.
 * @throws An error if the network request fails or the API returns an error status.
 */
export async function fetchFromApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const API_URL = getApiBaseUrl();
  const token = (await cookies()).get('token')?.value;

  // Check if token has expired before making the request
  if (token && isTokenExpired(token)) {
    redirect('/session-expired');
  }

  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  // Server actions do not pass through middleware.ts: each call gets its own id, sent to the API and logged here
  const correlationId = newCorrelationId();
  headers.set(CORRELATION_HEADER, correlationId);
  const log = logger.child({ correlationId, path, method: options.method ?? 'GET' });

  // Only a failure to reach the API (or to read its answer) is a "network error". The errors below used to be
  // thrown inside this try and caught by its own catch, so every HTTP failure reached callers as the generic
  // network error with no status: getProjectInScope could never tell a 403 or 404, and the French messages keyed
  // on the status in categorizeError never matched.
  const NETWORK_ERROR = 'A network error occurred. Please check the backend connection.';
  let response: Response;
  try {
    response = await fetch(`${API_URL}/${path}`, {
      ...options,
      headers,
      signal: withTimeout(options.signal),
    });
  } catch (error) {
    log.error('Network error fetching from API', error);
    throw new Error(NETWORK_ERROR);
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    // 4xx are the API's normal refusals (expired session, scope, validation); only 5xx are server faults
    (response.status >= 500 ? log.error : log.warn)('API error response', { status: response.status, errorBody });

    // Provide more specific error messages for common status codes
    if (response.status === 401) {
      // Dispatch auth error event for client-side handling
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('auth-error', {
            detail: { status: 401, path },
          })
        );
      }
      throw Object.assign(new Error(`Authentication required for ${path} (401)`), { status: 401 });
    } else if (response.status === 403) {
      // Enhanced 403 handling for ownership errors
      let errorData: unknown;
      try {
        errorData = JSON.parse(errorBody);
      } catch {
        errorData = { message: errorBody };
      }

      throw Object.assign(new Error(`Access forbidden for ${path} (403)`), {
        status: 403,
        response: { status: 403, data: errorData },
      });
    } else if (response.status === 404) {
      throw Object.assign(new Error(`Resource not found: ${path} (404)`), { status: 404 });
    } else {
      throw Object.assign(new Error(`Request failed with status ${response.status}`), { status: response.status });
    }
  }

  // Handle cases where the response body might be empty (e.g., for DELETE requests)
  try {
    const text = await response.text();
    return text ? JSON.parse(text) : ({} as T);
  } catch (error) {
    log.error('Network error fetching from API', error);
    throw new Error(NETWORK_ERROR);
  }
}

/** What a form's write to the API gave: the saved data, or the status and the server's own reason. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; serverMessage: string };

/**
 * The reason in an API error body: a plain string, `{ message }`, the workflow refusals' `{ error: { code, message } }`
 * (role not allowed, dossier incomplete, dossier changed in the meantime), or ASP.NET's `{ title, errors: {field: [..]} }`.
 */
function serverReason(body: string): string {
  const text = body.trim();
  if (!text) return '';
  try {
    const json = JSON.parse(text);
    if (typeof json === 'string') return json;
    if (json && typeof json === 'object') {
      const fieldErrors = json.errors && typeof json.errors === 'object' ? Object.values(json.errors).flat() : [];
      const first = fieldErrors.find((m): m is string => typeof m === 'string');
      const nested = json.error && typeof json.error === 'object' ? json.error.message : undefined;
      return (
        first ?? json.message ?? (typeof nested === 'string' ? nested : undefined) ?? json.detail ?? json.title ?? ''
      );
    }
  } catch {
    /* not JSON: the text itself */
  }
  return text.slice(0, 500);
}

/**
 * Same request as fetchFromApi, for form submissions: it answers with the outcome instead of throwing.
 *
 * fetchFromApi is a Server Action; what it throws reaches the browser without its message or its status in a
 * production build (Next.js hides server errors), so a form could only say "an error occurred" — never "this
 * e-mail is already used". The result crosses the boundary intact; lib/api-error.ts turns it into a French
 * message on the client.
 */
export async function mutateApi<T>(path: string, options: RequestInit = {}): Promise<ApiResult<T>> {
  const API_URL = getApiBaseUrl();
  const token = (await cookies()).get('token')?.value;
  if (token && isTokenExpired(token)) redirect('/session-expired');

  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const correlationId = newCorrelationId();
  headers.set(CORRELATION_HEADER, correlationId);
  const log = logger.child({ correlationId, path, method: options.method ?? 'GET' });

  let response: Response;
  try {
    response = await fetch(`${API_URL}/${path}`, { ...options, headers, signal: withTimeout(options.signal) });
  } catch (error) {
    log.error('Network error writing to API', error);
    return { ok: false, status: 0, serverMessage: '' };
  }

  const text = await response.text().catch(() => '');
  if (!response.ok) {
    (response.status >= 500 ? log.error : log.warn)('API error response', { status: response.status, errorBody: text });
    return { ok: false, status: response.status, serverMessage: serverReason(text) };
  }
  try {
    return { ok: true, data: (text ? JSON.parse(text) : {}) as T };
  } catch {
    return { ok: true, data: {} as T };
  }
}
