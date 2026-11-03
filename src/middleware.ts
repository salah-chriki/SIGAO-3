import { NextRequest, NextResponse } from 'next/server';

/**
 * Authenticates /api/* calls from the HttpOnly session cookie. The page only holds a placeholder token, so any
 * Authorization header it sends is replaced by the real JWT from the cookie before the request reaches the route
 * handlers or the rewrite to the API (next.config.ts). Without a session cookie the header is dropped.
 */
export function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  const token = req.cookies.get('token')?.value;
  if (token) headers.set('authorization', `Bearer ${token}`);
  else headers.delete('authorization');
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: '/api/:path*' };
