import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

/**
 * Document download API route
 * Handles authenticated document downloads with proper streaming and error handling
 */
export async function GET(req: NextRequest, { params }: { params: { documentId: string } }) {
  const { documentId } = params;
  const API_URL = getApiBaseUrl();

  // Validate document ID
  if (!documentId || documentId.trim() === '') {
    return new Response(
      JSON.stringify({ 
        error: { 
          code: 'INVALID_DOCUMENT_ID', 
          message: 'Document ID is required' 
        } 
      }),
      {
        status: 400,
        headers: { 'content-type': 'application/json' },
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
      'User-Agent': 'SIGAO-3-Frontend/1.0',
    };
    
    if (token) {
      requestHeaders['Authorization'] = `Bearer ${token}`;
    }

    console.log(`[Download] Attempting to download document ${documentId}`);
    
    const upstream = await fetch(`${API_URL}/documents/${encodeURIComponent(documentId)}/download`, {
      method: 'GET',
      headers: requestHeaders,
      cache: 'no-store',
      signal: AbortSignal.timeout(30000), // 30 second timeout
    });

    // Handle non-successful responses
    if (!upstream.ok) {
      console.error(`[Download] Upstream error: ${upstream.status} ${upstream.statusText}`);
      
      const contentType = upstream.headers.get('content-type') || '';
      
      if (contentType.includes('application/json')) {
        try {
          const errorBody = await upstream.json();
          return new Response(JSON.stringify(errorBody), {
            status: upstream.status,
            headers: { 'content-type': 'application/json' },
          });
        } catch {
          // Fallback if JSON parsing fails
          return new Response(
            JSON.stringify({ 
              error: { 
                code: 'UPSTREAM_ERROR', 
                message: `Download failed with status ${upstream.status}` 
              } 
            }),
            {
              status: upstream.status,
              headers: { 'content-type': 'application/json' },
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
            message: errorText || `Download failed with status ${upstream.status}` 
          } 
        }),
        {
          status: upstream.status,
          headers: { 'content-type': 'application/json' },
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
    ];
    
    passThroughHeaders.forEach((headerName) => {
      const headerValue = upstream.headers.get(headerName);
      if (headerValue) {
        responseHeaders.set(headerName, headerValue);
      }
    });

    // Security headers for downloads
    responseHeaders.set('x-content-type-options', 'nosniff');
    responseHeaders.set('x-download-options', 'noopen');
    responseHeaders.set('x-permitted-cross-domain-policies', 'none');
    
    // If no content-disposition header, create one
    if (!responseHeaders.has('content-disposition')) {
      responseHeaders.set('content-disposition', `attachment; filename="document-${documentId}"`);
    }

    console.log(`[Download] Successfully streaming document ${documentId}`);
    
    return new Response(upstream.body, {
      status: 200,
      headers: responseHeaders,
    });
    
  } catch (error) {
    console.error(`[Download] Error downloading document ${documentId}:`, error);
    
    // Handle different types of errors
    let errorMessage = 'Failed to download document';
    let errorCode = 'DOWNLOAD_ERROR';
    
    if (error instanceof Error) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError') { // AbortSignal.timeout() rejects with TimeoutError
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
          message: errorMessage 
        } 
      }),
      {
        status: 500,
        headers: { 'content-type': 'application/json' },
      }
    );
  }
}


