import type { LoginReason } from '@/lib/auth-copy';

/**
 * Where to send the user back after signing in. Only a path inside this app: `from` comes from the URL, so an
 * absolute or protocol-relative URL ("//evil.example") would be an open redirect.
 */
export function safeReturnPath(from: string | null | undefined): string | null {
  if (!from || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return null;
  // Browsers drop tabs and newlines from URLs and read "\" as "/": "/\t/evil.example" resolves to
  // https://evil.example (security audit R3-04). Refuse any control character or backslash, then check that the
  // path really stays on this origin once resolved.
  if (/[\u0000-\u001f\u007f\\]/.test(from)) return null;
  const base = 'https://sigao.invalid';
  try {
    if (new URL(from, base).origin !== base) return null;
  } catch {
    return null;
  }
  // Never back to an auth page: it would loop or sign the user out again
  if (/^\/(login|logout|session-expired|forgot-password|reset-password)(\/|\?|$)/.test(from)) return null;
  return from;
}

export type { LoginReason };

/** /login?from=<path>&reason=<why>, for the session watcher, the 401 handler, sign-out and the password pages. */
export function loginUrlFor(path: string, reason?: LoginReason): string {
  const params = new URLSearchParams();
  const from = safeReturnPath(path);
  if (from) params.set('from', from);
  if (reason) params.set('reason', reason);
  const query = params.toString();
  return query ? `/login?${query}` : '/login';
}
