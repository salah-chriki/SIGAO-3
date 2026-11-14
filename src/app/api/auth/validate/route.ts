import { NextRequest } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';
import { requestLogger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  const { log, correlationHeaders } = requestLogger(request, '/api/auth/validate');
  try {
    const token = request.headers.get('authorization')?.split(' ')[1];
    if (!token) {
      return new Response(JSON.stringify({ message: 'Unauthorized' }), {
        status: 401,
        headers: { ...correlationHeaders, 'Content-Type': 'application/json' },
      });
    }

    const API_URL = getApiBaseUrl();
    const response = await fetch(`${API_URL}/auth/validate`, {
      method: 'GET',
      headers: {
        ...correlationHeaders,
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.text();
      try {
        const parsedError = JSON.parse(errorData);
        return new Response(JSON.stringify({ message: parsedError.message || 'Failed to validate token' }), {
          status: response.status,
          headers: { ...correlationHeaders, 'Content-Type': 'application/json' },
        });
      } catch {
        return new Response(JSON.stringify({ message: 'Failed to validate token' }), {
          status: response.status,
          headers: { ...correlationHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const data = await response.json();
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { ...correlationHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    log.error('Error validating token:', error);
    return new Response(JSON.stringify({ message: 'An unexpected error occurred' }), {
      status: 500,
      headers: { ...correlationHeaders, 'Content-Type': 'application/json' },
    });
  }
}
