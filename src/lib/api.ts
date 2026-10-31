'use server';

import { cookies } from "next/headers";
import { getApiBaseUrl } from "./api-config";
import { isTokenExpired } from "./auth-utils";
import { redirect } from "next/navigation";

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
        redirect('/session-expired');
    }

    const headers = new Headers(options.headers || {});
    headers.set('Content-Type', 'application/json');
    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    // Only a failure to reach the API (or to read its answer) is a "network error". The errors below used to be
    // thrown inside this try and caught by its own catch, so every HTTP failure reached callers as the generic
    // network error with no status: getProjectInScope could never tell a 403 or 404, and the French messages keyed
    // on the status in categorizeError never matched.
    const NETWORK_ERROR = 'A network error occurred. Please check the backend connection.';
    let response: Response;
    try {
        response = await fetch(`${API_URL}/${path}`, {
            ...options,
            headers,
        });
    } catch (error) {
        console.error(`Network error fetching from API:`, { path, error });
        throw new Error(NETWORK_ERROR);
    }

    if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        console.error(`API Error: ${response.status} ${response.statusText}`, { path, errorBody });

        // Provide more specific error messages for common status codes
        if (response.status === 401) {
            // Dispatch auth error event for client-side handling
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('auth-error', {
                    detail: { status: 401, path }
                }));
            }
            throw Object.assign(new Error(`Authentication required for ${path} (401)`), { status: 401 });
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
            throw Object.assign(new Error(`Resource not found: ${path} (404)`), { status: 404 });
        } else {
            throw Object.assign(new Error(`Request failed with status ${response.status}`), { status: response.status });
        }
    }

    // Handle cases where the response body might be empty (e.g., for DELETE requests)
    try {
        const text = await response.text();
        return text ? JSON.parse(text) : ({} as T);
    } catch (error) {
        console.error(`Network error fetching from API:`, { path, error });
        throw new Error(NETWORK_ERROR);
    }
}