'use server';

import { cookies } from "next/headers";
import { getApiBaseUrl } from "./api-config";

/**
 * Checks if a JWT token has expired
 * @param {string} token - The JWT token to check
 * @returns {boolean} True if token has expired, false otherwise
 */
function isTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    const exp = payload.exp;
    
    if (!exp) return true;
    
    // Convert expiration time to milliseconds and compare with current time
    const expirationTime = exp * 1000;
    const currentTime = Date.now();
    
    return currentTime >= expirationTime;
  } catch (error) {
    // If we can't parse the token, consider it expired
    console.warn('Failed to parse token for expiration check:', error);
    return true;
  }
}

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

    // Check if token has expired before making the request
    if (token && isTokenExpired(token)) {
        // Dispatch auth error event for client-side handling
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('auth-error', { 
                detail: { status: 401, path, message: 'Token expired' } 
            }));
        }
        throw new Error(`Authentication required for ${path} (401) - Token expired`);
    }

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
            
            // Provide more specific error messages for common status codes
            if (response.status === 401) {
                // Dispatch auth error event for client-side handling
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('auth-error', { 
                        detail: { status: 401, path } 
                    }));
                }
                throw new Error(`Authentication required for ${path} (401)`);
            } else if (response.status === 403) {
                // Enhanced 403 handling for ownership errors
                let errorData;
                try {
                    errorData = JSON.parse(errorBody);
                } catch {
                    errorData = { message: errorBody };
                }
                
                const error = new Error(`Access forbidden for ${path} (403)`);
                (error as any).response = { status: 403, data: errorData };
                (error as any).status = 403;
                throw error;
            } else if (response.status === 404) {
                throw new Error(`Resource not found: ${path} (404)`);
            } else {
                throw new Error(`Request failed with status ${response.status}`);
            }
        }
        
        // Handle cases where the response body might be empty (e.g., for DELETE requests)
        const text = await response.text();
        return text ? JSON.parse(text) : ({} as T);

    } catch (error) {
        console.error(`Network error fetching from API:`, { path, error });
        throw new Error('A network error occurred. Please check the backend connection.');
    }
}