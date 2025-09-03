/**
 * Next.js API Route: Document Upload Proxy
 * 
 * This route acts as a proxy between the frontend and the C# backend's
 * /documents/upload endpoint, maintaining authentication and error handling
 * consistency with the existing SIGAO-3 architecture.
 */

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getApiBaseUrl } from '@/lib/api-config';

/**
 * Handle document upload requests
 * Proxies multipart/form-data uploads to the C# backend
 */
export async function POST(request: NextRequest) {
  try {
    // Get authentication token from cookies
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;

    if (!token) {
      console.warn('Upload attempt without valid authentication token');
      return NextResponse.json(
        { 
          error: { 
            code: 'INVALID_USER_TOKEN', 
            message: 'Authentication required' 
          } 
        },
        { status: 401 }
      );
    }

    // Get the backend API URL
    const backendUrl = getApiBaseUrl();
    
    // Forward the request to the C# backend
    // Note: We pass through the FormData directly to maintain file integrity
    const formData = await request.formData();
    
    // Log the incoming form data for debugging
    console.log('Incoming form data keys:', Array.from(formData.keys()));
    
    // Validate required fields in FormData
    if (!formData.has('File') || !formData.get('File')) {
      console.warn('Upload attempt missing required File field');
      return NextResponse.json(
        { 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'File is required' 
          } 
        },
        { status: 400 }
      );
    }
    
    if (!formData.has('Name') || !formData.get('Name')) {
      console.warn('Upload attempt missing required Name field');
      return NextResponse.json(
        { 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Document name is required' 
          } 
        },
        { status: 400 }
      );
    }
    
    if (!formData.has('Category') || !formData.get('Category')) {
      console.warn('Upload attempt missing required Category field');
      return NextResponse.json(
        { 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'Document category is required' 
          } 
        },
        { status: 400 }
      );
    }
    
    if (!formData.has('DaoId') || !formData.get('DaoId')) {
      console.warn('Upload attempt missing required DaoId field');
      return NextResponse.json(
        { 
          error: { 
            code: 'VALIDATION_ERROR', 
            message: 'DAO ID is required' 
          } 
        },
        { status: 400 }
      );
    }

    // Log the values being forwarded
    console.log('Forwarding upload request with:', {
      Name: formData.get('Name'),
      Category: formData.get('Category'),
      DaoId: formData.get('DaoId'),
      Description: formData.get('Description') || 'Not provided',
      File: (formData.get('File') as File).name
    });

    // Forward the request to the C# backend
    const response = await fetch(`${backendUrl}/documents/upload`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        // Don't set Content-Type - let fetch set it with the boundary for multipart
      },
      body: formData,
    });

    // Log the backend response for debugging
    console.log('Backend response status:', response.status);
    console.log('Backend response headers:', Object.fromEntries(response.headers.entries()));

    // Get the response data
    let responseData: any;
    const contentType = response.headers.get('content-type');
    
    try {
      if (contentType && contentType.includes('application/json')) {
        responseData = await response.json();
      } else {
        const textResponse = await response.text();
        responseData = { message: textResponse };
      }
    } catch (parseError) {
      // If we can't parse the response, create a generic one
      responseData = { 
        message: response.ok ? 'Upload successful' : 'Upload failed',
        success: response.ok
      };
    }

    // Log the response data
    console.log('Backend response data:', responseData);

    // Forward the response status and data
    if (response.ok) {
      console.log('Upload successful');
      return NextResponse.json(responseData, { status: response.status });
    } else {
      console.error('Backend upload error:', {
        status: response.status,
        statusText: response.statusText,
        data: responseData
      });
      return NextResponse.json(responseData, { status: response.status });
    }

  } catch (error) {
    console.error('Document upload proxy error:', error);
    
    return NextResponse.json(
      { 
        error: { 
          code: 'SERVER_ERROR', 
          message: 'Internal server error occurred during upload: ' + (error instanceof Error ? error.message : 'Unknown error')
        } 
      },
      { status: 500 }
    );
  }
}

/**
 * Handle preflight requests for CORS
 */
export async function OPTIONS() {
  return new Response(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}