'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidateTag } from 'next/cache';
import type { User } from './types';
import { fetchFromApi } from './api';

/**
 * Server action to logout user
 * Clears the authentication cookie and redirects to login page
 */
export async function logoutAction() {
  // Clear the token cookie
  (await cookies()).delete('token');
  
  // Redirect to login page
  redirect('/login');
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
    
    const response = await fetchFromApi('users', {
      method: 'POST',
      body: JSON.stringify(newUser),
    });

    revalidateTag('users');
    return response;
  } catch (error) {
    console.error('Error adding user:', error);
    return null;
  }
}

export async function updateUser(id: string, userData: Partial<Omit<User, 'id' | 'createdAt'>>) {
  try {
    await fetchFromApi(`users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...userData, updatedAt: new Date().toISOString() }),
    });
    revalidateTag('users');
  } catch (error) {
    console.error('Error updating user:', error);
  }
}

export async function deleteUser(id: string) {
  try {
    await fetchFromApi(`users/${id}`, {
      method: 'DELETE',
    });
    revalidateTag('users');
  } catch (error) {
    console.error('Error deleting user:', error);
  }
}