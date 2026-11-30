import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { logger } from '@/lib/logger';

/**
 * What the web server needs from its environment before it serves anything (production-readiness audit 2026-11-14).
 *
 * API_URL is used twice, at two different moments:
 * - at build time, `next build` writes it into the `/api/*` rewrite (next.config.ts), which is what the browser's
 *   calls go through;
 * - at run time, server actions and route handlers read it for their own calls to the API.
 * A server built for one API and started against another answers half of its requests from the wrong one, with no
 * error anywhere. Both values are therefore checked here, when the server starts.
 */
export interface ServerConfigReport {
  errors: string[];
  warnings: string[];
}

type Rewrite = { source?: string; destination?: string };

/** The destination `next build` recorded for the `/api/*` rewrite, or null when there is no build to read. */
// The build folder next.config.ts uses (NEXT_DIST_DIR, else .next): a second build beside the usual one is checked against its own manifest
export function builtApiDestination(
  // turbopackIgnore: a path computed at run time made Turbopack copy the whole project into the standalone build
  distDir = path.join(/*turbopackIgnore: true*/ process.cwd(), process.env.NEXT_DIST_DIR || '.next')
): string | null {
  const manifest = path.join(distDir, 'routes-manifest.json');
  if (!existsSync(manifest)) return null;
  try {
    const { rewrites } = JSON.parse(readFileSync(manifest, 'utf8')) as {
      rewrites?: Rewrite[] | { beforeFiles?: Rewrite[]; afterFiles?: Rewrite[]; fallback?: Rewrite[] };
    };
    const all = Array.isArray(rewrites)
      ? rewrites
      : [...(rewrites?.beforeFiles ?? []), ...(rewrites?.afterFiles ?? []), ...(rewrites?.fallback ?? [])];
    return all.find(r => r.source === '/api/:path*')?.destination ?? null;
  } catch {
    return null;
  }
}

export function checkServerConfiguration(
  env: Record<string, string | undefined> = process.env,
  builtDestination: string | null = builtApiDestination()
): ServerConfigReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const apiUrl = env.API_URL?.trim();

  if (!apiUrl) {
    errors.push('API_URL is not set. It is the address of the SIGAO API, for example http://localhost:5010/api.');
    return { errors, warnings };
  }

  let parsed: URL | null = null;
  try {
    parsed = new URL(apiUrl);
  } catch {
    errors.push('API_URL is not a valid URL.');
  }
  if (parsed && parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    errors.push('API_URL must start with http:// or https://.');
  }
  if (parsed && /\/$/.test(apiUrl)) {
    errors.push('API_URL must not end with a slash (expected form: http://host:port/api).');
  }

  const expected = `${apiUrl}/:path*`;
  if (builtDestination && builtDestination !== expected) {
    errors.push(
      'This build was made for another API than the one API_URL names now: the browser would call one and the ' +
        'server the other. Rebuild with the same API_URL (next build), or start with the API_URL used for the build.'
    );
  }

  if (parsed && parsed.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) {
    warnings.push('API_URL uses http:// to another machine: sessions travel in clear text between the two servers.');
  }
  return { errors, warnings };
}

/** The check at server start: warnings are logged; in production, errors are logged and stop the start. */
export function verifyServerConfigurationAtStartup(): void {
  if (process.env.NODE_ENV !== 'production') return;
  const { errors, warnings } = checkServerConfiguration();
  for (const warning of warnings) logger.warn('Configuration', { warning });
  if (errors.length > 0) {
    for (const error of errors) logger.error('Configuration', { error });
    throw new Error(`SIGAO web cannot start, the configuration is incomplete: ${errors.join(' | ')}`);
  }
  logger.info('SIGAO web starting', { version: process.env.SIGAO_VERSION ?? 'dev' });
}
