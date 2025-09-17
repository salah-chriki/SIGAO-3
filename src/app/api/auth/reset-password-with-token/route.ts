import { NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

export async function POST(request: Request) {
  console.log('=== Reset Password API Route Called ===');
  
  try {
    let body;
    try {
      body = await request.json();
      console.log('Request body:', body);
    } catch (parseError) {
      console.error('Failed to parse request body:', parseError);
      return NextResponse.json(
        { message: 'Invalid JSON in request body' },
        { status: 400 }
      );
    }
    
    // Extract values with correct field names
    const { token, NewPassword: password } = body;
    console.log('Parsed values - token:', typeof token, 'password:', typeof password);
    
    // Validate inputs with more detailed error messages
    if (!token) {
      console.log('Token validation failed: token is missing');
      return NextResponse.json(
        { message: 'Token is required' },
        { status: 400 }
      );
    }
    
    if (typeof token !== 'string') {
      console.log('Token validation failed: token is not a string');
      return NextResponse.json(
        { message: 'Token must be a string' },
        { status: 400 }
      );
    }
    
    if (!password) {
      console.log('Password validation failed: password is missing');
      return NextResponse.json(
        { message: 'New password is required' },
        { status: 400 }
      );
    }
    
    if (typeof password !== 'string') {
      console.log('Password validation failed: password is not a string');
      return NextResponse.json(
        { message: 'Password must be a string' },
        { status: 400 }
      );
    }
    
    // Check password length (minimum 8 characters)
    if (password.length < 8) {
      console.log('Password validation failed: password is too short');
      return NextResponse.json(
        { message: 'Password must be at least 8 characters long' },
        { status: 400 }
      );
    }
    
    console.log('Validation passed, forwarding to backend API');
    
    // Forward the request to the backend API
    const API_URL = getApiBaseUrl();
    const backendUrl = `${API_URL}/auth/reset-password-with-token`;
    console.log('Forwarding to backend API:', backendUrl);
    
    // Use the correct field names expected by the backend
    const backendRequestBody = {
      token,
      NewPassword: password
    };
    
    const backendResponse = await fetch(backendUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(backendRequestBody),
    });
    
    console.log('Backend API response:', {
      status: backendResponse.status,
      statusText: backendResponse.statusText,
    });
    
    if (!backendResponse.ok) {
      let errorMessage = 'Failed to reset password';
      let errorDetails = {};
      
      try {
        const errorData = await backendResponse.json();
        console.log('Backend error response:', errorData);
        
        // Handle the specific backend error format
        if (errorData.errors) {
          // Combine all validation errors into a single message
          const errorMessages: string[] = [];
          for (const [field, messages] of Object.entries(errorData.errors)) {
            if (Array.isArray(messages)) {
              errorMessages.push(...messages);
            }
          }
          if (errorMessages.length > 0) {
            errorMessage = errorMessages[0]; // Use the first error message
            errorDetails = errorData.errors;
          } else if (errorData.title) {
            errorMessage = errorData.title;
          }
        } else if (errorData.message) {
          errorMessage = errorData.message;
        } else if (errorData.title) {
          errorMessage = errorData.title;
        }
      } catch (parseError) {
        // If we can't parse the backend error, use the status text
        console.log('Failed to parse backend error response:', parseError);
        errorMessage = backendResponse.statusText || errorMessage;
      }
      
      return NextResponse.json(
        { 
          message: errorMessage,
          ...(Object.keys(errorDetails).length > 0 ? { errors: errorDetails } : {})
        },
        { status: backendResponse.status }
      );
    }
    
    const result = await backendResponse.json();
    console.log('Backend API success response:', result);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Reset password error:', error);
    return NextResponse.json(
      { message: 'An error occurred while resetting the password' },
      { status: 500 }
    );
  }
}