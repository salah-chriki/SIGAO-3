/**
 * The Content-Security-Policy of every page (security audit 2026-11-14). Scripts run only with the per-request nonce
 * that src/middleware.ts generates: Next.js reads it from this header and puts it on its own <script> tags, and
 * 'strict-dynamic' lets those load the app's chunks. An injected <script> or inline handler does not run, so an XSS
 * bug, should one appear, cannot read the page or act as the signed-in user.
 *
 * What the pages need besides 'self':
 * - styles: inline (React style attributes, Radix positioning, the Word preview's generated <style>);
 * - images and fonts: data: URIs; previews and exports: blob: URLs (images, PDF.js, downloads);
 * - the PDF.js worker: same origin (/pdf.worker.min.mjs), and blob: for the workers PDF.js may create;
 * - development only: 'unsafe-eval' (React's dev build and the bundler) and ws: (hot reload).
 */
export function contentSecurityPolicy(nonce: string, development = process.env.NODE_ENV === 'development'): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(development ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...(development ? ['ws:', 'wss:'] : [])],
    'worker-src': ["'self'", 'blob:'],
    'frame-src': ["'self'", 'blob:'],
    'media-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

/** A fresh nonce: 128 random bits, base64. */
export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
