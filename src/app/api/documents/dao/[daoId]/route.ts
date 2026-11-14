import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';
import { requestLogger } from '@/lib/logger';

/**
 * DAO documents API route
 * Retrieves and updates documents associated with a specific DAO ID
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ daoId: string }> }) {
  const { log, correlationHeaders } = requestLogger(req, '/api/documents/dao/[daoId]');
  const { daoId } = await params;
  const API_URL = getApiBaseUrl();

  // Validate DAO ID
  if (!daoId || daoId.trim() === '') {
    return new Response(
      JSON.stringify({
        error: {
          code: 'INVALID_DAO_ID',
          message: 'DAO ID is required',
        },
      }),
      {
        status: 400,
        headers: { ...correlationHeaders, 'content-type': 'application/json' },
      }
    );
  }

  try {
    // Get authentication token from multiple sources
    const cookieStore = await cookies();
    let token = cookieStore.get('token')?.value;

    // Fallback: check Authorization header from frontend
    if (!token) {
      const authHeader = req.headers.get('authorization');
      if (authHeader?.startsWith('Bearer ')) {
        token = authHeader.slice(7);
      }
    }

    // Prepare request headers
    const requestHeaders: Record<string, string> = {
      ...correlationHeaders,
      'content-type': 'application/json',
      'User-Agent': 'SIGAO-3-Frontend/1.0',
    };

    if (token) {
      requestHeaders['Authorization'] = `Bearer ${token}`;
    }

    const upstream = await fetch(`${API_URL}/documents/dao/${encodeURIComponent(daoId)}`, {
      method: 'GET',
      headers: requestHeaders,
      cache: 'no-store',
      signal: AbortSignal.timeout(15000), // 15 second timeout
    });

    if (!upstream.ok) {
      log.error(`[DAO Documents] Upstream error: ${upstream.status} ${upstream.statusText}`);

      const contentType = upstream.headers.get('content-type') || '';

      if (contentType.includes('application/json')) {
        try {
          const errorBody = await upstream.json();
          return new Response(JSON.stringify(errorBody), {
            status: upstream.status,
            headers: { ...correlationHeaders, 'content-type': 'application/json' },
          });
        } catch {
          // Fallback if JSON parsing fails
          return new Response(
            JSON.stringify({
              error: {
                code: 'UPSTREAM_ERROR',
                message: `Failed to fetch documents with status ${upstream.status}`,
              },
            }),
            {
              status: upstream.status,
              headers: { ...correlationHeaders, 'content-type': 'application/json' },
            }
          );
        }
      }

      // Handle non-JSON error responses
      const errorText = await upstream.text().catch(() => 'Unknown error');
      return new Response(
        JSON.stringify({
          error: {
            code: 'UPSTREAM_ERROR',
            message: errorText || `Failed to fetch documents with status ${upstream.status}`,
          },
        }),
        {
          status: upstream.status,
          headers: { ...correlationHeaders, 'content-type': 'application/json' },
        }
      );
    }

    // Successful response

    const data = await upstream.text();
    const responseContentType = upstream.headers.get('content-type') || 'application/json';

    return new Response(data, {
      status: 200,
      headers: {
        ...correlationHeaders,
        'content-type': responseContentType,
        'cache-control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error) {
    log.error(`[DAO Documents] Error fetching documents for DAO ${daoId}:`, error);

    // Handle different types of errors
    let errorMessage = 'Failed to fetch DAO documents';
    let errorCode = 'FETCH_ERROR';

    if (error instanceof Error) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError') {
        // AbortSignal.timeout() rejects with TimeoutError
        errorMessage = 'Request timed out while fetching documents';
        errorCode = 'TIMEOUT_ERROR';
      } else if (error.message.includes('fetch')) {
        errorMessage = 'Network error while fetching documents';
        errorCode = 'NETWORK_ERROR';
      } else {
        errorMessage = error.message;
      }
    }

    return new Response(
      JSON.stringify({
        error: {
          code: errorCode,
          message: errorMessage,
        },
      }),
      {
        status: 500,
        headers: { ...correlationHeaders, 'content-type': 'application/json' },
      }
    );
  }
}

/**
 * Update documents for a specific DAO
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ daoId: string }> }) {
  const { log, correlationHeaders } = requestLogger(req, '/api/documents/dao/[daoId]');
  const { daoId } = await params;
  const API_URL = getApiBaseUrl();

  // Validate DAO ID
  if (!daoId || daoId.trim() === '') {
    return new Response(
      JSON.stringify({
        error: {
          code: 'INVALID_DAO_ID',
          message: 'DAO ID is required',
        },
      }),
      {
        status: 400,
        headers: { ...correlationHeaders, 'content-type': 'application/json' },
      }
    );
  }

  try {
    // Parse request body: a body that is not JSON is the caller's mistake (400), not a server error
    let body: { documents?: unknown };
    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({
          error: {
            code: 'INVALID_REQUEST',
            message: 'Invalid request format',
          },
        }),
        {
          status: 400,
          headers: { ...correlationHeaders, 'content-type': 'application/json' },
        }
      );
    }
    const { documents } = body;

    if (!Array.isArray(documents)) {
      return new Response(
        JSON.stringify({
          error: {
            code: 'INVALID_DOCUMENTS',
            message: 'Documents must be an array',
          },
        }),
        {
          status: 400,
          headers: { ...correlationHeaders, 'content-type': 'application/json' },
        }
      );
    }

    // Get authentication token from multiple sources
    const cookieStore = await cookies();
    let token = cookieStore.get('token')?.value;

    // Fallback: check Authorization header from frontend
    if (!token) {
      const authHeader = req.headers.get('authorization');
      if (authHeader?.startsWith('Bearer ')) {
        token = authHeader.slice(7);
      }
    }

    if (!token) {
      return new Response(
        JSON.stringify({
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication token is required',
          },
        }),
        {
          status: 401,
          headers: { ...correlationHeaders, 'content-type': 'application/json' },
        }
      );
    }

    // Prepare request headers
    const requestHeaders: Record<string, string> = {
      ...correlationHeaders,
      'content-type': 'application/json',
      'User-Agent': 'SIGAO-3-Frontend/1.0',
      Authorization: `Bearer ${token}`,
    };

    const upstream = await fetch(`${API_URL}/documents/dao/${encodeURIComponent(daoId)}`, {
      method: 'PATCH',
      headers: requestHeaders,
      body: JSON.stringify({ documents }),
      signal: AbortSignal.timeout(15000), // 15 second timeout
    });

    if (!upstream.ok) {
      log.error(`[DAO Documents] Upstream update error: ${upstream.status} ${upstream.statusText}`);

      const contentType = upstream.headers.get('content-type') || '';

      if (contentType.includes('application/json')) {
        try {
          const errorBody = await upstream.json();
          return new Response(JSON.stringify(errorBody), {
            status: upstream.status,
            headers: { ...correlationHeaders, 'content-type': 'application/json' },
          });
        } catch {
          // Fallback if JSON parsing fails
          return new Response(
            JSON.stringify({
              error: {
                code: 'UPSTREAM_ERROR',
                message: `Failed to update documents with status ${upstream.status}`,
              },
            }),
            {
              status: upstream.status,
              headers: { ...correlationHeaders, 'content-type': 'application/json' },
            }
          );
        }
      }

      // Handle non-JSON error responses
      const errorText = await upstream.text().catch(() => 'Unknown error');
      return new Response(
        JSON.stringify({
          error: {
            code: 'UPSTREAM_ERROR',
            message: errorText || `Failed to update documents with status ${upstream.status}`,
          },
        }),
        {
          status: upstream.status,
          headers: { ...correlationHeaders, 'content-type': 'application/json' },
        }
      );
    }

    // Successful response

    const data = await upstream.text();
    const responseContentType = upstream.headers.get('content-type') || 'application/json';

    return new Response(data, {
      status: 200,
      headers: {
        ...correlationHeaders,
        'content-type': responseContentType,
        'cache-control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error) {
    log.error(`[DAO Documents] Error updating documents for DAO ${daoId}:`, error);

    // Handle different types of errors
    let errorMessage = 'Failed to update DAO documents';
    let errorCode = 'UPDATE_ERROR';

    if (error instanceof Error) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError') {
        // AbortSignal.timeout() rejects with TimeoutError
        errorMessage = 'Request timed out while updating documents';
        errorCode = 'TIMEOUT_ERROR';
      } else if (error.message.includes('fetch')) {
        errorMessage = 'Network error while updating documents';
        errorCode = 'NETWORK_ERROR';
      } else if (error.message.includes('JSON')) {
        errorMessage = 'Invalid request format';
        errorCode = 'INVALID_REQUEST';
      } else {
        errorMessage = error.message;
      }
    }

    return new Response(
      JSON.stringify({
        error: {
          code: errorCode,
          message: errorMessage,
        },
      }),
      {
        status: 500,
        headers: { ...correlationHeaders, 'content-type': 'application/json' },
      }
    );
  }
}
