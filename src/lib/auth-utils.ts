'use client';

import { useAuthStore } from '@/stores/auth-store';
import { useRouter } from 'next/navigation';

/**
 * Authentication utilities for consistent token handling across the application
 */

/**
 * Retrieves the authentication token from various storage locations
 * Priority: localStorage direct -> localStorage auth-storage -> cookies -> fallback
 * @returns {string | undefined} The authentication token or undefined if not found
 */
export const getAuthToken = (): string | undefined => {
  if (typeof window === 'undefined') {
    // Server-side, no access to localStorage
    return undefined;
  }
  
  try {
    // First, try direct token storage
    const directToken = localStorage.getItem('token') || localStorage.getItem('accessToken');
    if (directToken && directToken.trim() !== '') {
      return directToken;
    }
    
    // Second, try persisted auth storage (Zustand)
    const persistedAuth = localStorage.getItem('auth-storage');
    if (persistedAuth) {
      const parsed = JSON.parse(persistedAuth);
      const token = parsed?.state?.token || parsed?.token;
      if (token && token.trim() !== '') {
        return token;
      }
    }
    
    // Third, try to read from cookies as fallback
    const cookieToken = getCookieValue('token');
    if (cookieToken && cookieToken.trim() !== '') {
      // If found in cookies but not in localStorage, sync it
      localStorage.setItem('token', cookieToken);
      return cookieToken;
    }
  } catch (error) {
    console.warn('Failed to retrieve auth token:', error);
  }
  
  return undefined;
};

/**
 * Helper function to read cookie value by name
 * @param {string} name - Cookie name
 * @returns {string | undefined} Cookie value or undefined
 */
const getCookieValue = (name: string): string | undefined => {
  if (typeof document === 'undefined') return undefined;
  
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) {
    return parts.pop()?.split(';').shift();
  }
  return undefined;
};

/**
 * Downloads a file with proper authentication and error handling
 * @param {string} url - The download URL
 * @param {string} filename - The filename for the downloaded file
 * @param {Object} options - Additional options
 * @returns {Promise<boolean>} True if download was successful, false otherwise
 */
export const downloadFile = async (
  url: string, 
  filename: string, 
  options: {
    onError?: (error: string) => void;
    onProgress?: (loaded: number, total: number) => void;
  } = {}
): Promise<boolean> => {
  try {
    const token = getAuthToken();
    
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    const response = await fetch(url, {
      method: 'GET',
      headers,
      credentials: 'include',
    });
    
    if (!response.ok) {
      let errorMessage = `Download failed with status ${response.status}`;
      
      try {
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const errorData = await response.json();
          errorMessage = errorData?.error?.message || errorData?.message || errorMessage;
        } else {
          const errorText = await response.text();
          if (errorText.trim()) {
            errorMessage = errorText;
          }
        }
      } catch {
        // Use default error message if parsing fails
      }
      
      options.onError?.(errorMessage);
      return false;
    }
    
    // Get content length for progress tracking
    const contentLength = response.headers.get('content-length');
    const total = contentLength ? parseInt(contentLength, 10) : 0;
    
    // Read response as stream if progress callback is provided
    if (options.onProgress && total > 0 && response.body) {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        chunks.push(value);
        loaded += value.length;
        options.onProgress(loaded, total);
      }
      
      // Combine chunks into blob - convert Uint8Array to proper format
      const blob = new Blob(chunks as BlobPart[]);
      downloadBlob(blob, filename, response.headers);
    } else {
      // Simple blob download
      const blob = await response.blob();
      downloadBlob(blob, filename, response.headers);
    }
    
    return true;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown download error';
    options.onError?.(errorMessage);
    return false;
  }
};

/**
 * Downloads a blob as a file with proper filename extraction
 * @param {Blob} blob - The blob to download
 * @param {string} fallbackFilename - Fallback filename if none can be extracted
 * @param {Headers} responseHeaders - Response headers to extract filename from
 */
const downloadBlob = (blob: Blob, fallbackFilename: string, responseHeaders: Headers): void => {
  // Extract filename from Content-Disposition header
  const contentDisposition = responseHeaders.get('content-disposition') || '';
  const filenameMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
  const filename = filenameMatch 
    ? decodeURIComponent(filenameMatch[1] || filenameMatch[2]) 
    : fallbackFilename;
  
  // Create download link
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  
  // Trigger download
  document.body.appendChild(link);
  link.click();
  
  // Cleanup
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Creates headers with authentication token if available
 * @returns {Record<string, string>} Headers object with Authorization if token exists
 */
export const createAuthHeaders = (): Record<string, string> => {
  const token = getAuthToken();
  return token ? { 'Authorization': `Bearer ${token}` } : {};
};

/**
 * Custom hook to handle user logout
 * Clears authentication data and redirects to login page
 */
export function useLogout() {
  const { logout } = useAuthStore();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return { handleLogout };
}

/**
 * Function to redirect to login page
 * Can be used in server components or other contexts
 */
export function redirectToLogin() {
  if (typeof window !== 'undefined') {
    window.location.href = '/login';
  }
}

/**
 * Function to logout and redirect to login page
 * Can be used in server components or other contexts
 */
export function logoutAndRedirect() {
  if (typeof window !== 'undefined') {
    // Clear any stored authentication data
    localStorage.removeItem('token');
    localStorage.removeItem('accessToken');
    document.cookie = 'token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    
    // Redirect to login
    window.location.href = '/login';
  }
}

/**
 * Checks if a JWT token has expired
 * @param {string} token - The JWT token to check
 * @returns {boolean} True if token has expired, false otherwise
 */
export function isTokenExpired(token: string): boolean {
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
