import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { requestLogger } from '@/lib/logger';

/**
 * API route for replacing document files
 * Proxies requests to the C# backend's /documents/{documentId}/replace-file endpoint
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ documentId: string }> }) {
  const { log, correlationHeaders } = requestLogger(request, '/api/documents/[documentId]/replace-file');
  try {
    const { documentId } = await params;

    if (!documentId) {
      return NextResponse.json(
        { error: { code: 'MISSING_DOCUMENT_ID', message: 'Document ID is required' } },
        { status: 400 }
      );
    }

    // Get the API base URL from environment variables
    const apiBaseUrl = process.env.API_URL || 'http://localhost:5010/api';

    // Get authentication headers
    const cookieStore = await cookies();
    // login sets the `token` cookie, which every other route reads; `auth-token` is kept as a fallback
    const authToken =
      cookieStore.get('token')?.value ||
      cookieStore.get('auth-token')?.value ||
      request.headers.get('authorization')?.replace('Bearer ', '');

    if (!authToken) {
      return NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
        { status: 401 }
      );
    }

    // Get the FormData from the request
    const formData = await request.formData();

    // Validate that we have a file
    const file = formData.get('File') as File;
    if (!file) {
      return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'File is required' } }, { status: 400 });
    }

    // Prepare headers for the backend request
    const headers: Record<string, string> = {
      ...correlationHeaders,
      Authorization: `Bearer ${authToken}`,
    };

    // Forward the request to the C# backend
    const backendResponse = await fetch(`${apiBaseUrl}/documents/${encodeURIComponent(documentId)}/replace-file`, {
      method: 'PUT',
      headers,
      body: formData,
    });

    // Get the response data
    const responseData = await backendResponse.text();
    let jsonData;

    try {
      jsonData = responseData ? JSON.parse(responseData) : {};
    } catch {
      jsonData = { message: responseData };
    }

    // Return the response with the same status code
    return NextResponse.json(jsonData, {
      status: backendResponse.status,
    });
  } catch (error) {
    log.error('File replacement proxy error:', error);

    return NextResponse.json(
      {
        error: {
          code: 'PROXY_ERROR',
          message: 'Internal server error during file replacement',
        },
      },
      { status: 500 }
    );
  }
}
