import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';
import { requestLogger } from '@/lib/logger';
import { SESSION_COOKIE } from '@/lib/session-token';

/**
 * Sign-out. The API is told first, so the JWT stops being accepted there (a copy of it, from a shared workstation or
 * a proxy log, dies with the session instead of living until it expires); then the HttpOnly cookie, which the page
 * cannot clear, is expired. The cookie is cleared whatever the API answers: an expired or already revoked token
 * gets a 401, and an unreachable API must not keep anyone signed in on this browser.
 */
export async function POST(req: NextRequest) {
  const { log, correlationHeaders } = requestLogger(req, '/api/auth/logout');
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      await fetch(`${getApiBaseUrl()}/auth/logout`, {
        method: 'POST',
        headers: { ...correlationHeaders, Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
    } catch (error) {
      log.warn('Sign-out could not reach the API: the cookie is cleared, the token stays valid until it expires', error);
    }
  }

  const response = NextResponse.json({ message: 'Logged out' }, { headers: correlationHeaders });
  response.cookies.set({ name: SESSION_COOKIE, value: '', httpOnly: true, sameSite: 'strict', path: '/', maxAge: 0 });
  return response;
}
