import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';
import { requestLogger } from '@/lib/logger';

/**
 * Document download API route
 * Handles authenticated document downloads with proper streaming and error handling
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ documentId: string }> }) {
  const { log, correlationHeaders } = requestLogger(req, '/api/documents/[documentId]/download');
  const { documentId } = await params;
  const API_URL = getApiBaseUrl();

  // Validate document ID
  if (!documentId || documentId.trim() === '') {
    return new Response(
      JSON.stringify({
        error: {
          code: 'INVALID_DOCUMENT_ID',
          message: 'Document ID is required',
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
      'User-Agent': 'SIGAO-3-Frontend/1.0',
    };

    if (token) {
      requestHeaders['Authorization'] = `Bearer ${token}`;
    }

    // The in-page viewer asks for the bytes without Content-Disposition (see the API's DownloadDocument): the flag
    // has to reach the API, or the viewer gets the "attachment" answer it was meant to avoid.
    const preview = req.nextUrl.searchParams.get('preview') === 'true';

    // 30 s for the API to start answering, not for the whole transfer: a 10 MB tender file over a slow regional
    // link takes longer than that, and a timeout on the body would cut it short mid-stream. The reader closing the
    // preview (or the tab) stops the upstream request too.
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new DOMException('Download request timed out', 'TimeoutError')),
      30000
    );
    const onClientAbort = () => controller.abort(req.signal.reason);
    if (req.signal?.aborted) onClientAbort();
    else req.signal?.addEventListener('abort', onClientAbort, { once: true });

    let upstream: Response;
    try {
      upstream = await fetch(
        `${API_URL}/documents/${encodeURIComponent(documentId)}/download${preview ? '?preview=true' : ''}`,
        {
          method: 'GET',
          headers: requestHeaders,
          cache: 'no-store',
          signal: controller.signal,
        }
      );
    } finally {
      clearTimeout(timer);
    }

    // Handle non-successful responses
    if (!upstream.ok) {
      log.error(`[Download] Upstream error: ${upstream.status} ${upstream.statusText}`);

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
                message: `Download failed with status ${upstream.status}`,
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
            message: errorText || `Download failed with status ${upstream.status}`,
          },
        }),
        {
          status: upstream.status,
          headers: { ...correlationHeaders, 'content-type': 'application/json' },
        }
      );
    }

    // Successful response - prepare download headers
    const responseHeaders = new Headers();

    // Essential headers for file downloads
    const passThroughHeaders = [
      'content-type',
      'content-disposition',
      'content-length',
      'etag',
      'last-modified',
      'cache-control',
      'content-security-policy',
    ];

    passThroughHeaders.forEach(headerName => {
      const headerValue = upstream.headers.get(headerName);
      if (headerValue) {
        responseHeaders.set(headerName, headerValue);
      }
    });

    // Security headers for downloads
    responseHeaders.set('x-content-type-options', 'nosniff');
    responseHeaders.set('x-download-options', 'noopen');
    responseHeaders.set('x-permitted-cross-domain-policies', 'none');
    // This URL is in SIGAO's origin: opened directly in a tab, a stored file must not be able to run anything
    // there, whatever the API version behind it sends
    if (!responseHeaders.has('content-security-policy')) {
      responseHeaders.set(
        'content-security-policy',
        "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox"
      );
    }
    // Procurement documents: never kept by a shared cache or on a shared workstation's disk
    if (!responseHeaders.has('cache-control')) responseHeaders.set('cache-control', 'private, no-store');

    if (preview) {
      // bytes for the in-page viewer only
      responseHeaders.delete('content-disposition');
    } else if (!responseHeaders.has('content-disposition')) {
      // If no content-disposition header, create one
      responseHeaders.set(
        'content-disposition',
        `attachment; filename="document-${documentId.replace(/[^\w.-]/g, '_')}"`
      );
    }

    return new Response(upstream.body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (error) {
    log.error(`[Download] Error downloading document ${documentId}:`, error);

    // Handle different types of errors
    let errorMessage = 'Failed to download document';
    let errorCode = 'DOWNLOAD_ERROR';

    if (error instanceof Error) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError') {
        // AbortSignal.timeout() rejects with TimeoutError
        errorMessage = 'Download request timed out';
        errorCode = 'TIMEOUT_ERROR';
      } else if (error.message.includes('fetch')) {
        errorMessage = 'Network error while downloading document';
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
