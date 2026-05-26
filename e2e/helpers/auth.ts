import { request, type APIRequestContext } from '@playwright/test';
import { API_URL, BASE_URL, TestUser } from '../fixtures/test-users';

export interface AuthResult {
  token: string;
  user: { id: string; email: string; role: string; [key: string]: unknown };
}

export async function loginViaApi(user: TestUser): Promise<AuthResult> {
  const ctx = await request.newContext();
  const response = await ctx.post(`${API_URL}/auth/login`, {
    data: { email: user.email, password: user.password },
  });

  if (!response.ok()) {
    const body = await response.text();
    throw new Error(`Login failed for ${user.role} (${user.email}): ${response.status()} ${body}`);
  }

  const json = (await response.json()) as AuthResult;
  await ctx.dispose();
  return json;
}

export function buildStorageState(token: string) {
  const url = new URL(BASE_URL);
  // The auth-store uses Zustand `persist` middleware under the key "auth-storage"
  // with partialize: (state) => ({ token }). The stored shape is
  // { state: { token }, version: 0 } — anything else and the store will not
  // pick up the token on hydration and withAuth will redirect to /login.
  const zustandAuthStorage = JSON.stringify({ state: { token }, version: 0 });

  return {
    cookies: [
      {
        name: 'token',
        value: token,
        domain: url.hostname,
        path: '/',
        expires: Math.floor(Date.now() / 1000) + 604_800,
        httpOnly: false,
        secure: false,
        sameSite: 'Lax' as const,
      },
    ],
    origins: [
      {
        origin: BASE_URL,
        localStorage: [
          { name: 'token', value: token },
          { name: 'auth-storage', value: zustandAuthStorage },
        ],
      },
    ],
  };
}
