// This file is new
import { cookies } from 'next/headers';
import { getUser } from './data';
import type { User } from './types';

export async function getCurrentUser(): Promise<User | null> {
    const userId = (await cookies()).get('userId')?.value;
    if (!userId) {
        return null;
    }
    try {
        const user = await getUser(userId);
        return user;
    } catch (error) {
        console.error("Failed to fetch current user:", error);
        return null;
    }
}
