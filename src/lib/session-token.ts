/**
 * The real JWT lives only in an HttpOnly cookie set by the server (src/app/api/auth/login/route.ts), so a script
 * running in the page (XSS, a compromised dependency) cannot read it. The browser keeps this placeholder instead: an
 * unsigned, JWT-shaped string that carries only the expiry, which is all the client-side session logic needs
 * (isTokenExpired, "is there a session"). The API rejects it; src/middleware.ts swaps in the cookie's token on /api.
 */
export const SESSION_COOKIE = 'token';

/** The `exp` claim (seconds) of a JWT, or null when it cannot be read. */
export function jwtExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

/** A placeholder with the same expiry as the real token, useless as a credential. */
export function sessionPlaceholder(realToken: string): string {
  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64');
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ exp: jwtExpiry(realToken), placeholder: true })}.`;
}
