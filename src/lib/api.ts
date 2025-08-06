
'use server';

import { cookies } from "next/headers";
import { getApiBaseUrl } from "./api-config";
import { User } from "./types";

/**
 * A centralized fetch wrapper to handle API requests, including authentication.
 * This function should be used for all communication with the backend API.
 * It automatically retrieves the auth token from cookies and adds it to the request headers.
 * 
 * @param path The API endpoint path (e.g., 'users', 'projects/1').
 * @param options Standard RequestInit options for the fetch call.
 * @returns The JSON response from the API.
 * @throws An error if the network request fails or the API returns an error status.
 */
export async function fetchFromApi<T>(path: string, options: RequestInit = {}): Promise<T> {
    const API_URL = getApiBaseUrl();
    const token = (await cookies()).get('token')?.value;

    const headers = new Headers(options.headers || {});
    headers.set('Content-Type', 'application/json');
    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    try {
        const response = await fetch(`${API_URL}/${path}`, {
            ...options,
            headers,
        });

        if (!response.ok) {
            const errorBody = await response.text();
            console.error(`API Error: ${response.status} ${response.statusText}`, { path, errorBody });
            throw new Error(`Request failed with status ${response.status}`);
        }
        
        // Handle cases where the response body might be empty (e.g., for DELETE requests)
        const text = await response.text();
        return text ? JSON.parse(text) : ({} as T);

    } catch (error) {
        console.error(`Network error fetching from API:`, { path, error });
        throw new Error('A network error occurred. Please check the backend connection.');
    }
}
