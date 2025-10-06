/**
 * Utility functions for handling different types of errors in the application
 */

import { ErrorDetails } from '@/lib/error-handling';
import { ERROR_DICTIONARY } from '@/lib/error-dictionary';

/**
 * Utility functions for network errors
 */
export const networkErrorUtils = {
  isNetworkError: (error: any): boolean => {
    if (!error) return false;
    
    // Check for common network error indicators
    const message = (error.message || '').toLowerCase();
    return (
      message.includes('failed to fetch') ||
      message.includes('network error') ||
      message.includes('timeout') ||
      message.includes('aborted') ||
      message.includes('econnrefused') ||
      message.includes('econnreset') ||
      message.includes('enetunreach')
    );
  },
  
  isTimeoutError: (error: any): boolean => {
    if (!error) return false;
    
    const message = (error.message || '').toLowerCase();
    return message.includes('timeout') || message.includes('aborted');
  },
  
  getNetworkErrorMessage: (error: any): string => {
    if (networkErrorUtils.isTimeoutError(error)) {
      return ERROR_DICTIONARY.NETWORK.TIMEOUT.userMessage;
    }
    
    return ERROR_DICTIONARY.NETWORK.CONNECTION_FAILED.userMessage;
  }
};

/**
 * Utility functions for authentication errors
 */
export const authErrorUtils = {
  isAuthError: (error: any): boolean => {
    if (!error) return false;
    
    // Check for HTTP 401 status
    if (error.status === 401 || error.response?.status === 401) {
      return true;
    }
    
    // Check for auth-related error messages
    const message = (error.message || '').toLowerCase();
    return (
      message.includes('401') ||
      message.includes('unauthorized') ||
      message.includes('session expired') ||
      message.includes('token expired') ||
      message.includes('invalid token')
    );
  },
  
  getAuthErrorMessage: (error: any): string => {
    return ERROR_DICTIONARY.AUTH.SESSION_EXPIRED.userMessage;
  }
};

/**
 * Utility functions for permission errors
 */
export const permissionErrorUtils = {
  isPermissionError: (error: any): boolean => {
    if (!error) return false;
    
    // Check for HTTP 403 status
    if (error.status === 403 || error.response?.status === 403) {
      return true;
    }
    
    // Check for permission-related error messages
    const message = (error.message || '').toLowerCase();
    return (
      message.includes('403') ||
      message.includes('forbidden') ||
      message.includes('permission') ||
      message.includes('access denied') ||
      message.includes('insufficient privileges')
    );
  },
  
  getPermissionErrorMessage: (error: any): string => {
    // Check for specific permission error types
    const message = (error.message || '').toLowerCase();
    
    if (message.includes('document_ownership_required') || message.includes('ownership')) {
      return ERROR_DICTIONARY.PERMISSION.DOCUMENT_OWNERSHIP_REQUIRED.userMessage;
    }
    
    if (message.includes('admin_privileges_required') || message.includes('admin')) {
      return ERROR_DICTIONARY.PERMISSION.ADMIN_PRIVILEGES_REQUIRED.userMessage;
    }
    
    return ERROR_DICTIONARY.PERMISSION.INSUFFICIENT_PRIVILEGES.userMessage;
  }
};

/**
 * Utility functions for validation errors
 */
export const validationErrorUtils = {
  isValidationError: (error: any): boolean => {
    if (!error) return false;
    
    // Check for HTTP 400 status
    if (error.status === 400 || error.response?.status === 400) {
      return true;
    }
    
    // Check for validation-related error messages
    const message = (error.message || '').toLowerCase();
    return (
      message.includes('400') ||
      message.includes('validation') ||
      message.includes('invalid') ||
      message.includes('required')
    );
  },
  
  getValidationErrorMessage: (error: any): string => {
    // Try to extract structured validation errors
    if (error && typeof error === 'object') {
      if (error.errors) {
        // Extract the first error message from validation errors
        const firstFieldErrors = Object.values(error.errors)[0];
        if (Array.isArray(firstFieldErrors) && firstFieldErrors.length > 0) {
          return firstFieldErrors[0];
        }
      } else if (error.message) {
        return error.message;
      }
    }
    
    return ERROR_DICTIONARY.VALIDATION.INVALID_INPUT.userMessage;
  },
  
  parseValidationErrors: (error: any): Record<string, string[]> => {
    if (error && typeof error === 'object' && error.errors) {
      return error.errors;
    }
    
    return {};
  }
};

/**
 * Utility functions for file errors
 */
export const fileErrorUtils = {
  isFileError: (error: any): boolean => {
    if (!error) return false;
    
    const message = (error.message || '').toLowerCase();
    return (
      message.includes('file size') ||
      message.includes('file type') ||
      message.includes('unsupported') ||
      message.includes('duplicate')
    );
  },
  
  isFileSizeError: (error: any): boolean => {
    if (!error) return false;
    
    const message = (error.message || '').toLowerCase();
    return message.includes('too large') || message.includes('file size');
  },
  
  isFileTypeError: (error: any): boolean => {
    if (!error) return false;
    
    const message = (error.message || '').toLowerCase();
    return message.includes('unsupported') || message.includes('file type');
  },
  
  getFileErrorMessage: (error: any): string => {
    if (fileErrorUtils.isFileSizeError(error)) {
      return ERROR_DICTIONARY.FILE.FILE_TOO_LARGE.userMessage;
    }
    
    if (fileErrorUtils.isFileTypeError(error)) {
      return ERROR_DICTIONARY.FILE.UNSUPPORTED_FILE_TYPE.userMessage;
    }
    
    return ERROR_DICTIONARY.GENERIC.userMessage;
  }
};

/**
 * Utility functions for server errors
 */
export const serverErrorUtils = {
  isServerError: (error: any): boolean => {
    if (!error) return false;
    
    // Check for HTTP 5xx status codes
    const status = error.status || error.response?.status;
    return status >= 500 && status < 600;
  },
  
  isServiceUnavailableError: (error: any): boolean => {
    const status = error.status || error.response?.status;
    return status === 503;
  },
  
  getServerErrorMessage: (error: any): string => {
    if (serverErrorUtils.isServiceUnavailableError(error)) {
      return ERROR_DICTIONARY.SERVER.SERVICE_UNAVAILABLE.userMessage;
    }
    
    return ERROR_DICTIONARY.SERVER.INTERNAL_ERROR.userMessage;
  }
};

/**
 * Generic error handling utilities
 */
export const genericErrorUtils = {
  getErrorMessage: (error: unknown): string => {
    if (error instanceof Error) {
      return error.message || ERROR_DICTIONARY.GENERIC.userMessage;
    }
    
    if (typeof error === 'string') {
      return error || ERROR_DICTIONARY.GENERIC.userMessage;
    }
    
    return ERROR_DICTIONARY.GENERIC.userMessage;
  },
  
  createErrorDetails: (error: unknown): ErrorDetails => {
    const message = genericErrorUtils.getErrorMessage(error);
    
    return {
      code: 'UNKNOWN_ERROR',
      message,
      userMessage: message,
      retryable: false
    };
  }
};

/**
 * Fallback error handler for unknown errors
 */
export const fallbackErrorUtils = {
  /**
   * Creates a safe error message for unknown errors
   */
  createFallbackErrorMessage: (error: unknown, context?: string): string => {
    // Try to extract meaningful information from the error
    let errorMessage = '';
    
    if (error instanceof Error) {
      errorMessage = error.message;
    } else if (typeof error === 'string') {
      errorMessage = error;
    } else if (error && typeof error === 'object') {
      // Try common error object properties
      const errorObj = error as any;
      errorMessage = errorObj.message || errorObj.error?.message || errorObj.description || '';
    }
    
    // If we still don't have a meaningful message, use a generic one
    if (!errorMessage || errorMessage.trim().length === 0) {
      errorMessage = ERROR_DICTIONARY.GENERIC.userMessage;
    }
    
    // Add context if provided
    if (context) {
      return `${context} : ${errorMessage}`;
    }
    
    return errorMessage;
  },
  
  /**
   * Logs unknown errors for debugging purposes
   */
  logUnknownError: (error: unknown, context?: string): void => {
    console.warn('Unknown error encountered:', {
      error,
      context,
      timestamp: new Date().toISOString(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown',
      url: typeof window !== 'undefined' ? window.location.href : 'Unknown'
    });
  },
  
  /**
   * Creates comprehensive error details for unknown errors
   */
  handleUnknownError: (error: unknown, context?: string): ErrorDetails => {
    // Log the unknown error for debugging
    fallbackErrorUtils.logUnknownError(error, context);
    
    // Create a user-friendly message
    const userMessage = fallbackErrorUtils.createFallbackErrorMessage(error, context);
    
    return {
      code: 'UNKNOWN_ERROR',
      message: userMessage,
      userMessage,
      retryable: false
    };
  }
};

/**
 * Main error categorization utility that combines all error types with fallback
 */
export function categorizeErrorByType(error: unknown, context?: string): ErrorDetails {
  try {
    // Handle null/undefined errors
    if (!error) {
      return {
        ...ERROR_DICTIONARY.GENERIC,
        message: 'Erreur inconnue',
        userMessage: ERROR_DICTIONARY.GENERIC.userMessage
      };
    }
    
    // Network errors
    if (networkErrorUtils.isNetworkError(error)) {
      return {
        ...ERROR_DICTIONARY.NETWORK.CONNECTION_FAILED,
        userMessage: networkErrorUtils.getNetworkErrorMessage(error)
      };
    }
    
    // Authentication errors
    if (authErrorUtils.isAuthError(error)) {
      return {
        ...ERROR_DICTIONARY.AUTH.SESSION_EXPIRED,
        userMessage: authErrorUtils.getAuthErrorMessage(error)
      };
    }
    
    // Permission errors
    if (permissionErrorUtils.isPermissionError(error)) {
      return {
        ...ERROR_DICTIONARY.PERMISSION.INSUFFICIENT_PRIVILEGES,
        userMessage: permissionErrorUtils.getPermissionErrorMessage(error)
      };
    }
    
    // Validation errors
    if (validationErrorUtils.isValidationError(error)) {
      return {
        ...ERROR_DICTIONARY.VALIDATION.INVALID_INPUT,
        userMessage: validationErrorUtils.getValidationErrorMessage(error)
      };
    }
    
    // File errors
    if (fileErrorUtils.isFileError(error)) {
      return {
        ...ERROR_DICTIONARY.FILE.FILE_TOO_LARGE, // Default file error
        userMessage: fileErrorUtils.getFileErrorMessage(error)
      };
    }
    
    // Server errors
    if (serverErrorUtils.isServerError(error)) {
      return {
        ...ERROR_DICTIONARY.SERVER.INTERNAL_ERROR,
        userMessage: serverErrorUtils.getServerErrorMessage(error)
      };
    }
    
    // If we can't categorize the error, use the fallback handler
    return fallbackErrorUtils.handleUnknownError(error, context);
  } catch (handlerError) {
    // If our error handling logic fails, fallback to a safe default
    console.error('Error in error handling logic:', handlerError);
    return fallbackErrorUtils.handleUnknownError(error, context);
  }
}
