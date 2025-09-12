'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

/**
 * Server action to clear the auth token cookie and redirect to login
 * This can be called from client components
 */
export async function clearAuthTokenAndRedirect() {
    (await cookies()).delete('token');
    redirect('/login');
}

/**
 * Server action to clear the auth token cookie only
 * This can be called from client components or server actions
 */
export async function clearAuthToken() {
    (await cookies()).delete('token');
}

/**
 * Server action to handle logout
 * Clears the auth token and redirects to login
 */
export async function logoutAction() {
    (await cookies()).delete('token');
    redirect('/login');
}