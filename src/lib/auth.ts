'use server';

import { cookies } from 'next/headers';
import type { User } from './types';
import { fetchFromApi } from './api';

export async function getCurrentUser(): Promise<User | null> {
    const token = (await cookies()).get('token')?.value;
    if (!token) {
        return null;
    }
    try {
        // Call the correct endpoint based on the backend implementation
        const user = await fetchFromApi<User>('auth/users/me');
        return user;
    } catch (error) {
        console.error("Failed to fetch current user:", error);
        // Return null without trying to delete cookies here
        // Cookie deletion should be handled in a Server Action or client component
        return null;
    }
}

/**
 * Server action to clear the auth token cookie
 * This can be called from client components or server actions
 */
export async function clearAuthToken() {
    (await cookies()).delete('token');
}