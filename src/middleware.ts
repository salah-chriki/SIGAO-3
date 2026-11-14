import { NextRequest, NextResponse } from 'next/server';
import { correlationIdOf, CORRELATION_HEADER } from '@/lib/logger';
import { contentSecurityPolicy, newNonce } from '@/lib/content-security-policy';

/**
 * /api/*: authenticates calls from the HttpOnly session cookie. The page only holds a placeholder token, so any
 * Authorization header it sends is replaced by the real JWT from the cookie before the request reaches the route
 * handlers or the rewrite to the API (next.config.ts). Without a session cookie the header is dropped.
 *
 * It also gives each call a correlation id (kept when the caller sent a well-formed one): the rewrite forwards it
 * to the API, route handlers read it for their own logs and forward it too, and the response echoes it, so one
 * user action can be followed from the browser through the Next.js server to the API's logs.
 *
 * Pages: a Content-Security-Policy with a nonce of its own for every request (src/lib/content-security-policy.ts).
 * Next.js reads the nonce from the request's header and puts it on its scripts; the root layout reads the request
 * headers, so every page is rendered per request (a page prerendered at build time would carry no nonce).
 */
export function middleware(req: NextRequest) {
  if (!req.nextUrl.pathname.startsWith('/api/')) {
    const policy = contentSecurityPolicy(newNonce());
    const headers = new Headers(req.headers);
    headers.set('content-security-policy', policy);
    const response = NextResponse.next({ request: { headers } });
    response.headers.set('content-security-policy', policy);
    return response;
  }

  const headers = new Headers(req.headers);
  const token = req.cookies.get('token')?.value;
  if (token) headers.set('authorization', `Bearer ${token}`);
  else headers.delete('authorization');

  const correlationId = correlationIdOf(req);
  headers.set(CORRELATION_HEADER, correlationId);

  const response = NextResponse.next({ request: { headers } });
  response.headers.set(CORRELATION_HEADER, correlationId);
  return response;
}

export const config = {
  matcher: [
    '/api/:path*',
    // pages: not the build's static files, the app icons, the PDF.js worker or public images (no HTML, nothing to protect)
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|images/|pdf\\.worker\\.min\\.mjs).*)',
  ],
};
