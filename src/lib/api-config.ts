/**
 * Centralized API configuration utility
 * Provides consistent API URL handling across the application
 */

/**
 * Get the appropriate API base URL based on the environment
 * - Server-side: Uses direct backend URL from environment variable
 * - Client-side: Uses Next.js proxy route
 */
export const getApiBaseUrl = (): string => {
    // if (typeof window === 'undefined') {
        // We are on the server, so we can use the direct URL to the backend
        return process.env.API_URL || 'https://sigao.loca.lt/api';
    // }
    // We are on the client, so we use the Next.js proxy rewrite
    // return '/api';
};

/**
 * Get the API host for preconnect optimization
 */
export const getApiHost = (): string => {
    return process.env.NEXT_PUBLIC_API_HOST || 'https://sigao.loca.lt';
};