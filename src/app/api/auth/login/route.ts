import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';
import { SESSION_COOKIE, jwtExpiry, sessionPlaceholder } from '@/lib/session-token';
import { requestLogger } from '@/lib/logger';

/**
 * Login proxy. The API's JWT is stored in an HttpOnly, SameSite=Strict cookie and never sent to the page: the
 * response carries the user and a placeholder token with the same expiry (see src/lib/session-token.ts).
 */
export async function POST(req: NextRequest) {
  const { log, correlationHeaders } = requestLogger(req, '/api/auth/login');
  const forwardedFor = req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip');
  let upstream: Response;
  try {
    upstream = await fetch(`${getApiBaseUrl()}/auth/login`, {
      method: 'POST',
      headers: {
        ...correlationHeaders,
        'Content-Type': 'application/json',
        ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}),
      },
      body: await req.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    log.error('Login proxy could not reach the API', error);
    return NextResponse.json({ message: 'Le serveur est injoignable.' }, { status: 502, headers: correlationHeaders });
  }

  const text = await upstream.text();
  if (!upstream.ok) {
    return new NextResponse(text, {
      status: upstream.status,
      headers: { ...correlationHeaders, 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
    });
  }

  const { token, user, expiresAt } = JSON.parse(text) as { token: string; user: unknown; expiresAt?: string };
  const exp = jwtExpiry(token);
  const response = NextResponse.json({ user, expiresAt, token: sessionPlaceholder(token) });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'strict',
    secure: req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https',
    path: '/',
    ...(exp ? { expires: new Date(exp * 1000) } : {}),
  });
  return response;
}
