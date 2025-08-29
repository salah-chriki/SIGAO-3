import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

export async function GET(_req: NextRequest, { params }: { params: { daoId: string } }) {
  const { daoId } = params;
  const API_URL = getApiBaseUrl();

  try {
    const token = (await cookies()).get('token')?.value;

    const upstream = await fetch(`${API_URL}/documents/dao/${encodeURIComponent(daoId)}`, {
      method: 'GET',
      headers: {
        'content-type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      cache: 'no-store',
    });

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => '');
      return new Response(text, { status: upstream.status, headers: { 'content-type': upstream.headers.get('content-type') || 'text/plain' } });
    }

    const data = await upstream.text();
    return new Response(data, { status: 200, headers: { 'content-type': upstream.headers.get('content-type') || 'application/json' } });
  } catch (error) {
    return new Response(JSON.stringify({ error: { code: 'PROXY_ERROR', message: 'Failed to proxy documents list' } }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  }
}


