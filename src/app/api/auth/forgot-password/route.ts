import { NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

export async function POST(request: Request) {
  try {
    const { email } = await request.json();
    
    // Validate email
    if (!email || typeof email !== 'string') {
      return NextResponse.json(
        { message: 'Email is required' },
        { status: 400 }
      );
    }
    
    // Forward the request to the backend API
    const API_URL = getApiBaseUrl();
    const backendResponse = await fetch(`${API_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    });
    
    // If the backend request fails, we still return success to prevent email enumeration
    if (!backendResponse.ok) {
      console.error('Backend forgot password request failed:', await backendResponse.text());
      // We still return success to prevent email enumeration attacks
    }
    
    // Always return success to prevent email enumeration
    return NextResponse.json({ 
      message: 'If an account with that email exists, a password reset link has been sent.' 
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    // Always return success to prevent email enumeration
    return NextResponse.json({ 
      message: 'If an account with that email exists, a password reset link has been sent.' 
    });
  }
}