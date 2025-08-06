
import { unstable_cache } from 'next/cache';
import type { User, Direction, Division } from './types';
import { getApiBaseUrl } from './api-config';

async function fetchFromApi<T>(path: string, options?: RequestInit): Promise<T> {
  try {
    console.log(process.env.API_URL);
    const baseUrl = getApiBaseUrl();
    const res = await fetch(`${baseUrl}/${path}`, {
      ...options,
      // Add timeout and better error handling
      signal: AbortSignal.timeout(10000), // 10 second timeout
    });
    
    if (!res.ok) {
      console.error(`Failed to fetch ${path}:`, res.statusText);
      return [] as T; 
    }
    return res.json();
  } catch (error) {
    console.error(`Error fetching ${path}:`, error);
    return [] as T;
  }
}

// Cache static data that doesn't change often
export const getUsers = (): Promise<User[]> => fetchFromApi<User[]>('users');

export const getDirections = (): Promise<Direction[]> => fetchFromApi<Direction[]>('directions');

export const getDivisions = (): Promise<Division[]> => fetchFromApi<Division[]>('divisions');

export const getUser = (id: string): Promise<User | null> => fetchFromApi<User | null>(`users/${id}`);


// export const getUsers = unstable_cache(
//   (): Promise<User[]> => fetchFromApi<User[]>('users'),
//   ['users'],
//   { revalidate: 3600, tags: ['users'] } // 1 hour
// );
// export const getDirections = unstable_cache(
//   (): Promise<Direction[]> => fetchFromApi<Direction[]>('directions'),
//   ['directions'],
//   { revalidate: 3600, tags: ['directions'] } // 1 hour
// );
// export const getDivisions = unstable_cache(
//   (): Promise<Division[]> => fetchFromApi<Division[]>('divisions'),
//   ['divisions'],
//   { revalidate: 3600, tags: ['divisions'] } // 1 hour
// );