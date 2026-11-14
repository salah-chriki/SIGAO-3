import { NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';
import { requestLogger } from '@/lib/logger';

/**
 * Reset-password-with-token proxy. The body carries the reset token and the new password in clear text: never log
 * it, nor the API's answer.
 */
export async function POST(request: Request) {
  const { log, correlationHeaders } = requestLogger(request, '/api/auth/reset-password-with-token');
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ message: 'Invalid JSON in request body' }, { status: 400 });
    }

    const { token, newPassword: password } = body;

    if (!token) return NextResponse.json({ message: 'Token is required' }, { status: 400 });
    if (typeof token !== 'string') return NextResponse.json({ message: 'Token must be a string' }, { status: 400 });
    if (!password) return NextResponse.json({ message: 'New password is required' }, { status: 400 });
    if (typeof password !== 'string') {
      return NextResponse.json({ message: 'Password must be a string' }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ message: 'Password must be at least 8 characters long' }, { status: 400 });
    }

    const backendResponse = await fetch(`${getApiBaseUrl()}/auth/reset-password-with-token`, {
      method: 'POST',
      headers: { ...correlationHeaders, 'Content-Type': 'application/json' },
      // field names the API expects
      body: JSON.stringify({ token, NewPassword: password }),
    });

    if (!backendResponse.ok) {
      let errorMessage = 'Failed to reset password';
      let errorDetails: Record<string, unknown> = {};

      try {
        const errorData = await backendResponse.json();
        if (errorData.errors) {
          // ASP.NET validation problem: show the first message, pass all of them on
          const errorMessages = Object.values(errorData.errors).flatMap(messages =>
            Array.isArray(messages) ? messages : []
          );
          if (errorMessages.length > 0) {
            errorMessage = errorMessages[0];
            errorDetails = errorData.errors;
          } else if (errorData.title) {
            errorMessage = errorData.title;
          }
        } else if (errorData.message) {
          errorMessage = errorData.message;
        } else if (errorData.title) {
          errorMessage = errorData.title;
        }
      } catch {
        errorMessage = backendResponse.statusText || errorMessage;
      }

      return NextResponse.json(
        {
          message: errorMessage,
          ...(Object.keys(errorDetails).length > 0 ? { errors: errorDetails } : {}),
        },
        { status: backendResponse.status }
      );
    }

    return NextResponse.json(await backendResponse.json());
  } catch (error) {
    log.error('Reset password error:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ message: 'An error occurred while resetting the password' }, { status: 500 });
  }
}
