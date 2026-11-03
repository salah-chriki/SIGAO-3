import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session-token';

/** An HttpOnly cookie cannot be cleared from the page: the server does it. */
export async function POST() {
  const response = NextResponse.json({ message: 'Logged out' });
  response.cookies.set({ name: SESSION_COOKIE, value: '', httpOnly: true, sameSite: 'strict', path: '/', maxAge: 0 });
  return response;
}
