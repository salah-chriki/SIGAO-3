import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // A second dev server beside the usual one (another API build, another port) needs its own build folder:
  // NEXT_DIST_DIR=.next-alt. Unset, the default .next.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // NEXT_OUTPUT=standalone: a self-contained server (server.js plus only the node_modules it needs), what the Windows
  // Server release ships (SIGAO-API/scripts/deploy/Build-SigaoRelease.ps1). Unset, the usual build for `next start`.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  // Type errors fail the build (CI has no separate tsc step). Lint runs separately via `npm run lint`
  // (eslint.config.mjs): since Next.js 16 `next build` no longer lints.
  // Performance optimizations
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  // exceljs runs in the browser only (exports, previews). The server render resolves to its browser build too: the Node
  // build pulls in unzipper, whose optional S3 client is not installed and fails the build.
  turbopack: {
    resolveAlias: { exceljs: 'exceljs/dist/exceljs.min.js' },
  },
  compress: true,
  poweredByHeader: false,
  // Browser hardening on every page and route (security audit 2026-11-14, A14-08): no framing by another site
  // (clickjacking on the workflow buttons), no MIME sniffing, no full URL in the Referer sent to other origins, no
  // <base>/<object>/foreign form targets. Script and style sources are not restricted here: Next.js injects inline
  // scripts, and a nonce-based script-src is a separate change to test page by page.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
          { key: 'X-Frame-Options', value: 'DENY' },
          // Honoured by browsers over HTTPS only (ignored on http://localhost): once the site has been reached over
          // HTTPS, the browser refuses to talk to it in clear text for a year
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.API_URL || 'http://localhost:5010/api'}/:path*`,
      },
    ];
  },
};

export default nextConfig;
