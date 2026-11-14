'use client';

import { useCallback } from 'react';
import { toast } from '@/hooks/use-toast';
import { ErrorDetails, categorizeError } from '@/lib/error-handling';
import { isPermissionError } from '@/lib/error-handling';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { logger } from '@/lib/logger';

/**
 * Centralized error handling hook with consistent French error messages
 * Provides utilities for handling different types of errors in the application
 */
export function useErrorHandler() {
  /**
   * Handles API errors with appropriate user-friendly messages
   */
  const handleApiError = useCallback((error: unknown, context?: string) => {
    const errorDetails = categorizeError(error);
    if (isRedirectError(error)) return errorDetails;

    // The action and the error's category, never its text: the toast below is all the user gets, this is for support
    logger.warn('Action failed', { action: context, code: errorDetails.code, retryable: errorDetails.retryable });
    toast({
      variant: 'destructive',
      title: getTitleForErrorType(errorDetails),
      description: errorDetails.userMessage,
      duration: 5000,
    });

    return errorDetails;
  }, []);

  /**
   * Handles form validation errors with structured error parsing
   */
  const handleValidationError = useCallback((error: any) => {
    let errorMessage = 'Une erreur de validation est survenue. Veuillez vérifier les informations saisies.';

    // Parse structured validation errors
    if (error && typeof error === 'object') {
      if (error.errors) {
        // Extract the first error message from validation errors
        const firstFieldErrors = Object.values(error.errors)[0];
        if (Array.isArray(firstFieldErrors) && firstFieldErrors.length > 0) {
          errorMessage = firstFieldErrors[0];
        }
      } else if (error.message) {
        errorMessage = error.message;
      }
    }

    toast({
      variant: 'destructive',
      title: 'Erreur de validation',
      description: errorMessage,
    });

    return {
      code: 'VALIDATION_ERROR',
      message: errorMessage,
      userMessage: errorMessage,
      retryable: false,
    } as ErrorDetails;
  }, []);

  /**
   * Handles permission errors with appropriate messages
   */
  const handlePermissionError = useCallback((error: any, action?: string) => {
    const defaultMessage = action
      ? `Vous n’avez pas les permissions nécessaires pour ${action}.`
      : "Vous n’avez pas les autorisations nécessaires pour effectuer cette action.";

    const errorMessage = error?.message || defaultMessage;

    toast({
      variant: 'destructive',
      title: 'Permission refusée',
      description: errorMessage,
    });

    return {
      code: 'PERMISSION_ERROR',
      message: errorMessage,
      userMessage: errorMessage,
      retryable: false,
    } as ErrorDetails;
  }, []);

  /**
   * Handles network errors with user-friendly messages
   */
  const handleNetworkError = useCallback((error?: string) => {
    const errorMessage = error || 'Impossible de se connecter au serveur. Veuillez vérifier votre connexion internet.';

    toast({
      variant: 'destructive',
      title: 'Erreur de connexion',
      description: errorMessage,
    });

    return {
      code: 'NETWORK_ERROR',
      message: errorMessage,
      userMessage: errorMessage,
      retryable: true,
    } as ErrorDetails;
  }, []);

  /**
   * Handles authentication errors and redirects to login
   */
  const handleAuthError = useCallback((error?: string) => {
    const errorMessage = error || 'Votre session a expiré. Veuillez vous reconnecter.';

    toast({
      variant: 'destructive',
      title: 'Session expirée',
      description: errorMessage,
    });

    // Dispatch custom event for global auth error handling
    const event = new CustomEvent('auth-error', {
      detail: {
        status: 401,
        message: errorMessage,
      },
    });
    window.dispatchEvent(event);

    return {
      code: 'AUTH_ERROR',
      message: errorMessage,
      userMessage: errorMessage,
      retryable: false,
    } as ErrorDetails;
  }, []);

  /**
   * Handles generic errors with fallback messages
   */
  const handleGenericError = useCallback((error: unknown, context?: string) => {
    const errorDetails = categorizeError(error);

    const title = context ? `Erreur - ${context}` : 'Erreur inattendue';
    const description = errorDetails.userMessage || 'Une erreur inattendue est survenue. Veuillez réessayer.';

    toast({
      variant: 'destructive',
      title,
      description,
    });

    return errorDetails;
  }, []);

  /**
   * Shows a success message
   */
  const showSuccess = useCallback((title: string, description?: string) => {
    toast({
      title,
      description,
      variant: 'default',
    });
  }, []);

  /**
   * Shows an informational message
   */
  const showInfo = useCallback((title: string, description?: string) => {
    toast({
      title,
      description,
      variant: 'default',
    });
  }, []);

  /**
   * Shows a warning message
   */
  const showWarning = useCallback((title: string, description?: string) => {
    toast({
      title,
      description,
      variant: 'default',
    });
  }, []);

  /**
   * Shows only the error message without a title
   */
  const showErrorWithoutTitle = useCallback((message: string) => {
    toast({
      description: message,
      variant: 'destructive',
    });
  }, []);

  return {
    handleApiError,
    handleValidationError,
    handlePermissionError,
    handleNetworkError,
    handleAuthError,
    handleGenericError,
    showSuccess,
    showInfo,
    showWarning,
    showErrorWithoutTitle,
    isPermissionError,
  };
}

/**
 * Gets appropriate title based on error type
 */
function getTitleForErrorType(errorDetails: ErrorDetails): string {
  switch (errorDetails.code) {
    case 'NETWORK_ERROR':
      return 'Erreur de connexion';
    case 'TIMEOUT_ERROR':
      return 'Délai dépassé';
    case 'AUTH_ERROR':
      return 'Session expirée';
    case 'PERMISSION_ERROR':
    case 'DOCUMENT_OWNERSHIP_REQUIRED':
    case 'ADMIN_PRIVILEGES_REQUIRED':
      return 'Permission refusée';
    case 'FILE_SIZE_ERROR':
    case 'FILE_TYPE_ERROR':
    case 'DUPLICATE_FILE':
      return 'Erreur de fichier';
    case 'VALIDATION_ERROR':
      return 'Erreur de validation';
    case 'SERVER_ERROR':
      return 'Erreur serveur';
    case 'SERVICE_UNAVAILABLE':
      return 'Service indisponible';
    default:
      return 'Erreur';
  }
}
