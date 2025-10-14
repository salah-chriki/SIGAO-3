'use client';

import { getApiBaseUrl } from "./api-config";
import { isTokenExpired } from "./auth-utils";

/**
 * Client-side API utility for handling authenticated requests
 * This utility provides consistent error handling for authentication errors
 * and automatically dispatches auth-error events for 401 responses.
 */

/**
 * A centralized fetch wrapper for client-side API requests
 * @param path The API endpoint path
 * @param options Standard RequestInit options
 * @returns The JSON response from the API
 */
export async function fetchFromApiClient<T>(path: string, options: RequestInit = {}): Promise<T> {
    const API_URL = getApiBaseUrl();
    
    // Get token from localStorage
    const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
    
    // Check if token has expired before making the request
    if (token && isTokenExpired(token)) {
        // Dispatch auth error event for consistent handling
        window.dispatchEvent(new CustomEvent('auth-error', { 
            detail: { status: 401, path, message: 'Token expired' } 
        }));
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
            credentials: 'include',
        });

        if (!response.ok) {
            const errorBody = await response.text();
            
            // Provide more specific error messages for common status codes
            if (response.status === 401) {
                // Dispatch auth error event for client-side handling
                window.dispatchEvent(new CustomEvent('auth-error', { 
                    detail: { status: 401, path } 
                }));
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