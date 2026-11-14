/**
 * Document upload proxy: forwards the multipart form to the API's POST /documents/upload with the session
 * cookie's token, after checking the required fields so an incomplete form never reaches the API.
 */

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getApiBaseUrl } from '@/lib/api-config';
import { requestLogger } from '@/lib/logger';

const REQUIRED_FIELDS: ReadonlyArray<[field: string, message: string]> = [
  ['File', 'File is required'],
  ['Name', 'Document name is required'],
  ['Category', 'Document category is required'],
  ['DaoId', 'DAO ID is required'],
];

const errorResponse = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

export async function POST(request: NextRequest) {
  const { log, correlationHeaders } = requestLogger(request, '/api/documents/upload');
  try {
    const token = (await cookies()).get('token')?.value;
    if (!token) return errorResponse(401, 'INVALID_USER_TOKEN', 'Authentication required');

    // The form is passed through as is (fetch sets the multipart boundary)
    const formData = await request.formData();
    for (const [field, message] of REQUIRED_FIELDS) {
      if (!formData.get(field)) return errorResponse(400, 'VALIDATION_ERROR', message);
    }

    const response = await fetch(`${getApiBaseUrl()}/documents/upload`, {
      method: 'POST',
      headers: { ...correlationHeaders, Authorization: `Bearer ${token}` },
      body: formData,
    });

    let responseData: unknown;
    try {
      responseData = response.headers.get('content-type')?.includes('application/json')
        ? await response.json()
        : { message: await response.text() };
    } catch {
      responseData = { message: response.ok ? 'Upload successful' : 'Upload failed', success: response.ok };
    }

    if (!response.ok) log.error('Backend upload error:', response.status, response.statusText);
    return NextResponse.json(responseData, { status: response.status });
  } catch (error) {
    log.error('Document upload proxy error:', error);
    return errorResponse(
      500,
      'SERVER_ERROR',
      'Internal server error occurred during upload: ' + (error instanceof Error ? error.message : 'Unknown error')
    );
  }
}
