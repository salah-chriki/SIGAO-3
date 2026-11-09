import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Type errors fail the build (CI has no separate tsc step). Lint runs separately via `npm run lint` (eslint.config.mjs).
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Performance optimizations
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  compress: true,
  poweredByHeader: false,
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
