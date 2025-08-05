
'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import type { Project, User, Bid } from './types';
import { getApiBaseUrl } from './api-config';

const API_URL = getApiBaseUrl();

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
