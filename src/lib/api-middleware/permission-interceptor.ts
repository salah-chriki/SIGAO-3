/**
 * API interceptor for handling document ownership permission errors
 *
 * This module provides interceptor functionality to catch 403 Forbidden responses
 * and convert them to user-friendly ownership error messages.
 */

import { mapToOwnershipError, extractDocumentInfoFromError, type OwnershipError } from '@/lib/error-handling';
import { logger } from '@/lib/logger';

/**
 * Permission error event that can be listened to by UI components
 */
export interface PermissionErrorEvent extends CustomEvent {
  detail: {
    error: OwnershipError;
    originalError: any;
    timestamp: number;
  };
}

/**
 * Global permission error handler that dispatches events for UI components to handle
 */
class PermissionErrorHandler {
  private static instance: PermissionErrorHandler;
  private listeners: Set<(error: OwnershipError) => void> = new Set();

  static getInstance(): PermissionErrorHandler {
    if (!PermissionErrorHandler.instance) {
      PermissionErrorHandler.instance = new PermissionErrorHandler();
    }
    return PermissionErrorHandler.instance;
  }

  /**
   * Add a listener for permission errors
   */
  addListener(callback: (error: OwnershipError) => void): () => void {
    this.listeners.add(callback);

    // Return unsubscribe function
    return () => {
      this.listeners.delete(callback);
    };
  }

  /**
   * Handle a permission error and notify all listeners
   */
  handleError(originalError: any, documentId?: string, documentName?: string): OwnershipError {
    const { documentId: extractedDocId, documentName: extractedDocName } = extractDocumentInfoFromError(originalError);

    const ownershipError = mapToOwnershipError(
      originalError.response?.data || originalError,
      documentId || extractedDocId,
      documentName || extractedDocName
    );

    // Notify all listeners
    this.listeners.forEach(listener => {
      try {
        listener(ownershipError);
      } catch (error) {
        logger.error('Error in permission error listener:', error);
      }
    });

    // Dispatch browser event for components that prefer event listeners
    if (typeof window !== 'undefined') {
      const event: PermissionErrorEvent = new CustomEvent('permission-error', {
        detail: {
          error: ownershipError,
          originalError,
          timestamp: Date.now(),
        },
      }) as PermissionErrorEvent;

      window.dispatchEvent(event);
    }

    return ownershipError;
  }

  /**
   * Clear all listeners (useful for testing)
   */
  clearListeners(): void {
    this.listeners.clear();
  }
}

/**
 * Interceptor function for fetch requests to handle permission errors
 */
export async function interceptPermissionErrors<T>(
  fetchPromise: Promise<T>,
  context?: { documentId?: string; documentName?: string }
): Promise<T> {
  try {
    return await fetchPromise;
  } catch (error: any) {
    // Check if this is a permission error
    if (error.response?.status === 403 || error.status === 403) {
      const handler = PermissionErrorHandler.getInstance();
      const ownershipError = handler.handleError(error, context?.documentId, context?.documentName);

      // Re-throw with enhanced error information
      const enhancedError = new Error(ownershipError.userMessage);
      (enhancedError as any).ownershipError = ownershipError;
      (enhancedError as any).originalError = error;
      throw enhancedError;
    }

    // Re-throw non-permission errors as-is
    throw error;
  }
}

/**
 * Hook for React components to listen to permission errors
 */
export function usePermissionErrorHandler(callback: (error: OwnershipError) => void): (() => void) | void {
  if (typeof window === 'undefined') return;

  const handler = PermissionErrorHandler.getInstance();

  // Set up listener
  const unsubscribe = handler.addListener(callback);

  // Clean up on unmount (this should be called in useEffect cleanup)
  return unsubscribe;
}

/**
 * Enhanced fetch wrapper that includes permission error handling
 */
export async function fetchWithPermissionHandling<T>(
  fetchFunction: () => Promise<T>,
  context?: { documentId?: string; documentName?: string; operation?: string }
): Promise<T> {
  return interceptPermissionErrors(fetchFunction(), context);
}

/**
 * Utility to check if an error is a permission error with ownership information
 */
export function isOwnershipError(error: any): error is Error & { ownershipError: OwnershipError } {
  return error && typeof error === 'object' && 'ownershipError' in error;
}

/**
 * Extract ownership error from an enhanced error object
 */
export function getOwnershipError(error: any): OwnershipError | null {
  if (isOwnershipError(error)) {
    return error.ownershipError;
  }
  return null;
}

// Export singleton instance for direct access
export const permissionErrorHandler = PermissionErrorHandler.getInstance();
