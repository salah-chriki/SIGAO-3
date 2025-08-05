
'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import type { Project, User, Bid } from './types';
import { cookies } from 'next/headers';
import { getApiBaseUrl } from './api-config';

const API_URL = getApiBaseUrl();

// --- Authentication ---
export async function login(userId: string) {
    const cookieStore = cookies();
    (await cookieStore).set('userId', userId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 7, // One week
        path: '/',
    });
}

export async function logout() {
    // Clear the authentication cookie
    (await cookies()).delete('userId');
    
    // Invalidate all cached data using tags
    revalidateTag('users');
    revalidateTag('directions');
    revalidateTag('divisions');    
}

export async function switchUser(userId: string) {
    await login(userId);
    revalidatePath('/', 'layout');
}


// --- User Management ---

export async function addUser(userData: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt'>>) {
  try {
    const newUser = {
      ...userData,
      id: `user-${Date.now()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const response = await fetch(`${API_URL}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newUser),
    });
    if (!response.ok) {
      throw new Error('Failed to add user');
    }
    revalidateTag('users');
    return await response.json();
  } catch (error) {
    console.error('Error adding user:', error);
    return null;
  }
}

export async function updateUser(id: string, userData: Partial<Omit<User, 'id' | 'createdAt'>>) {
  try {
    const response = await fetch(`${API_URL}/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...userData, updatedAt: new Date().toISOString() }),
    });
    if (!response.ok) {
      throw new Error('Failed to update user');
    }
    revalidateTag('users');
  } catch (error) {
    console.error('Error updating user:', error);
  }
}

export async function deleteUser(id: string) {
  try {
    const response = await fetch(`${API_URL}/users/${id}`, {
      method: 'DELETE',
    });
    if (!response.ok) {
      throw new Error('Failed to delete user');
    }
    revalidateTag('users');
  } catch (error) {
    console.error('Error deleting user:', error);
  }
}
