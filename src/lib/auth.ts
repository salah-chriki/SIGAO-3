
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
        // Assuming there is an endpoint to get the current user by token
        const user = await fetchFromApi<User>('auth/me');
        return user;
    } catch (error) {
        console.error("Failed to fetch current user:", error);
        // This likely means the token is invalid, so we clear it.
        (await
            // This likely means the token is invalid, so we clear it.
            cookies()).delete('token');
        return null;
    }
}
