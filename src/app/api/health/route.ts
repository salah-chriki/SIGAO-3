import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Probe of the web server. Anonymous, like any probe, and it says nothing but statuses.
 *
 * GET /api/health         the Next.js server answers (liveness: no dependency is touched).
 * GET /api/health?deep=1  it also asks the API for its own readiness (database and document store): 503 when the
 *                         API is unreachable or not ready, with which of the two, so "the site is down" can be
 *                         told apart from "the API is down" and "the database is down" from one URL.
 */
export async function GET(req: NextRequest) {
  const version = process.env.SIGAO_VERSION ?? 'dev';
  if (!req.nextUrl.searchParams.has('deep')) {
    return NextResponse.json({ status: 'Healthy', version }, { headers: NO_STORE });
  }

  const apiRoot = getApiBaseUrl().replace(/\/api\/?$/, '');
  try {
    const upstream = await fetch(`${apiRoot}/health/ready`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const body = (await upstream.json().catch(() => null)) as { status?: string; checks?: unknown } | null;
    return NextResponse.json(
      {
        status: upstream.ok ? 'Healthy' : 'Unhealthy',
        version,
        api: { status: body?.status ?? (upstream.ok ? 'Healthy' : 'Unhealthy'), checks: body?.checks ?? [] },
      },
      { status: upstream.ok ? 200 : 503, headers: NO_STORE }
    );
  } catch {
    return NextResponse.json(
      { status: 'Unhealthy', version, api: { status: 'Unreachable', checks: [] } },
      { status: 503, headers: NO_STORE }
    );
  }
}
