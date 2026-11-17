'use server';

/**
 * Session start-up data in one server action (perf/adr/0001).
 *
 * Next.js runs server actions from one client one at a time, so the six start-up fetches cost six round
 * trips even when started together. These actions do the same calls on the server, in parallel, and
 * return every result at once. Each dataset comes back as its outcome (data or error message) so the
 * stores apply it with their unchanged success and error handling.
 */
import type { PasswordStatus } from '@/models/password';
import { cookies } from 'next/headers';
import { getApiBaseUrl } from './api-config';
import { fetchFromApi } from './api';

export type Outcome<T> = { ok: true; data: T } | { ok: false; error: string };

export type StartupDataset = 'directions' | 'divisions' | 'users' | 'projectMasters' | 'notifications';

export type StartupData = Partial<Record<StartupDataset, Outcome<unknown>>>;

export interface SessionBootstrap {
  /** The /auth/validate response, or null when the backend couldn't be reached */
  validate: { status: number; body: unknown } | null;
  /** Present when validation succeeded */
  passwordStatus?: Outcome<PasswordStatus>;
  /** Present when validation succeeded and the password doesn't need changing */
  data?: StartupData;
}

// Next.js signals redirect() / notFound() with errors whose digest starts with "NEXT_"
const isNextControlFlow = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  String((error as { digest?: unknown }).digest ?? '').startsWith('NEXT_');

// On the server: lib/data's getters fetch from the browser (/api rewrite)
const loaders: Record<StartupDataset, () => Promise<unknown>> = {
  directions: () => fetchFromApi('directions'),
  divisions: () => fetchFromApi('divisions'),
  users: () => fetchFromApi('users'),
  projectMasters: () => fetchFromApi('projectMasters'),
  notifications: () => fetchFromApi('notifications/my-notifications/feed', { cache: 'no-store' }),
};

/** Loads the requested start-up datasets in parallel */
export async function getStartupData(datasets: StartupDataset[]): Promise<StartupData> {
  const results = await Promise.all(
    datasets.map(async (name): Promise<[StartupDataset, Outcome<unknown>]> => {
      try {
        return [name, { ok: true, data: await loaders[name]() }];
      } catch (error) {
        // A redirect (expired cookie token) must still happen, as it did when each loader was its own action
        if (isNextControlFlow(error)) throw error;
        return [name, { ok: false, error: error instanceof Error ? error.message : String(error) }];
      }
    })
  );
  return Object.fromEntries(results);
}

/**
 * restoreSession() in one call: validate the token, then the password status, then the datasets. Same
 * requests and order as the client did, so the client can make the same decisions from the results.
 */
export async function getSessionBootstrap(token: string, datasets: StartupDataset[]): Promise<SessionBootstrap> {
  const API_URL = getApiBaseUrl();
  // The page only holds a placeholder: the real token is in the HttpOnly cookie
  let sessionToken = token;
  try {
    sessionToken = (await cookies()).get('token')?.value ?? token;
  } catch {
    /* not inside a request (tests, scripts): keep the token we were given */
  }
  const auth = { Authorization: `Bearer ${sessionToken}` };

  let validate: SessionBootstrap['validate'];
  try {
    const response = await fetch(`${API_URL}/auth/validate`, {
      headers: { ...auth, 'Content-Type': 'application/json' },
    });
    const text = await response.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* keep the text */
    }
    validate = { status: response.status, body };
  } catch {
    return { validate: null };
  }
  const validated =
    validate.status >= 200 && validate.status < 300 && (validate.body as { valid?: boolean })?.valid === true;
  if (!validated) return { validate };

  let passwordStatus: Outcome<PasswordStatus>;
  try {
    const response = await fetch(`${API_URL}/auth/password-status`, { headers: auth, cache: 'no-store' });
    passwordStatus = response.ok
      ? { ok: true, data: (await response.json()) as PasswordStatus }
      : { ok: false, error: `Request failed with status ${response.status}` };
  } catch (error) {
    passwordStatus = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  if (passwordStatus.ok && (passwordStatus.data.needsChange || passwordStatus.data.isExpired)) {
    return { validate, passwordStatus };
  }

  return { validate, passwordStatus, data: await getStartupData(datasets) };
}
