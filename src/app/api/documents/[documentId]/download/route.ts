import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

export async function GET(_req: NextRequest, { params }: { params: { documentId: string } }) {
  const { documentId } = params;
  const API_URL = getApiBaseUrl();

  try {
    const token = (await cookies()).get('token')?.value;

    const upstream = await fetch(`${API_URL}/documents/${encodeURIComponent(documentId)}/download`, {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      // We want to stream the body through
      cache: 'no-store',
    });

    if (!upstream.ok) {
      const contentType = upstream.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = await upstream.json().catch(() => ({}));
        return new Response(JSON.stringify(body), {
          status: upstream.status,
          headers: { 'content-type': 'application/json' },
        });
      }
      const text = await upstream.text().catch(() => '');
      return new Response(text, { status: upstream.status });
    }

    // Pass through headers relevant to download
    const headers = new Headers();
    const passThroughHeaders = [
      'content-type',
      'content-disposition',
      'content-length',
      'etag',
      'last-modified',
      'x-content-type-options',
    ];
    passThroughHeaders.forEach((h) => {
      const v = upstream.headers.get(h);
      if (v) headers.set(h, v);
    });

    return new Response(upstream.body, {
      status: 200,
      headers,
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: { code: 'PROXY_ERROR', message: 'Failed to proxy download' } }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  }
}


