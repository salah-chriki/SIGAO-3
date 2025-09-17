'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { X, AlertTriangle, Lock, Shield, RefreshCw } from 'lucide-react';
import { type OwnershipError } from '@/lib/error-handling';
import { permissionErrorHandler } from '@/lib/api-middleware/permission-interceptor';

/**
 * Props for the PermissionErrorHandler component
 */
interface PermissionErrorHandlerProps {
  /** Whether to show errors as toast notifications */
  showAsToast?: boolean;
  /** Maximum number of errors to display at once */
  maxErrors?: number;
  /** Auto-dismiss timeout in milliseconds (0 to disable) */
  autoDismissTimeout?: number;
  /** Custom className for styling */
  className?: string;
  /** Callback when an error is dismissed */
  onErrorDismissed?: (error: OwnershipError) => void;
  /** Callback when retry is clicked */
  onRetry?: (error: OwnershipError) => void;
}

/**
 * Internal error state with display metadata
 */
interface ErrorState extends OwnershipError {
  id: string;
  timestamp: number;
  dismissed: boolean;
}

/**
 * Component for displaying ownership-related permission errors
 * 
 * This component listens for permission errors and displays them in a user-friendly way.
 * It handles different types of ownership errors with appropriate icons and messages.
 */
export function PermissionErrorHandler({
  showAsToast = false,
  maxErrors = 3,
  autoDismissTimeout = 5000,
  className = '',
  onErrorDismissed,
  onRetry
}: PermissionErrorHandlerProps) {
  const [errors, setErrors] = useState<ErrorState[]>([]);

  /**
   * Handle new permission errors
   */
  const handlePermissionError = useCallback((ownershipError: OwnershipError) => {
    const errorState: ErrorState = {
      ...ownershipError,
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
      dismissed: false
    };

    setErrors(prevErrors => {
      // Remove oldest errors if we exceed maxErrors
      const newErrors = [...prevErrors, errorState];
      if (newErrors.length > maxErrors) {
        return newErrors.slice(-maxErrors);
      }
      return newErrors;
    });

    // Auto-dismiss if timeout is set
    if (autoDismissTimeout > 0) {
      setTimeout(() => {
        dismissError(errorState.id);
      }, autoDismissTimeout);
    }
  }, [maxErrors, autoDismissTimeout]);

  /**
   * Dismiss a specific error
   */
  const dismissError = useCallback((errorId: string) => {
    setErrors(prevErrors => {
      const error = prevErrors.find(e => e.id === errorId);
      if (error && onErrorDismissed) {
        onErrorDismissed(error);
      }
      return prevErrors.filter(e => e.id !== errorId);
    });
  }, [onErrorDismissed]);

  /**
   * Handle retry action
   */
  const handleRetry = useCallback((error: ErrorState) => {
    if (onRetry) {
      onRetry(error);
    }
    dismissError(error.id);
  }, [onRetry, dismissError]);

  /**
   * Clear all errors
   */
  const clearAllErrors = useCallback(() => {
    setErrors([]);
  }, []);

  /**
   * Set up error listener
   */
  useEffect(() => {
    const unsubscribe = permissionErrorHandler.addListener(handlePermissionError);
    return unsubscribe;
  }, [handlePermissionError]);

  /**
   * Get appropriate icon for error type
   */
  const getErrorIcon = (errorType: OwnershipError['type']) => {
    switch (errorType) {
      case 'ownership':
        return <Lock className="h-4 w-4" />;
      case 'admin_required':
        return <Shield className="h-4 w-4" />;
      case 'authentication':
        return <RefreshCw className="h-4 w-4" />;
      default:
        return <AlertTriangle className="h-4 w-4" />;
    }
  };

  /**
   * Get appropriate variant for error type
   */
  const getErrorVariant = (errorType: OwnershipError['type']): 'default' | 'destructive' => {
    switch (errorType) {
      case 'authentication':
        return 'default';
      default:
        return 'destructive';
    }
  };

  /**
   * Render individual error
   */
  const renderError = (error: ErrorState) => (
    <Alert 
      key={error.id} 
      variant={getErrorVariant(error.type)}
      className={`mb-2 ${showAsToast ? 'shadow-lg border' : ''}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-start space-x-2">
          {getErrorIcon(error.type)}
          <div className="flex-1">
            <AlertDescription className="text-sm">
              {error.userMessage}
              {error.documentName && (
                <div className="mt-1 text-xs opacity-75">
                  Document: {error.documentName}
                </div>
              )}
            </AlertDescription>
          </div>
        </div>
        
        <div className="flex items-center space-x-1 ml-2">
          {/* Retry button for certain error types */}
          {(error.type === 'authentication' || error.type === 'general') && onRetry && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleRetry(error)}
              className="h-6 w-6 p-0"
              title="Réessayer"
            >
              <RefreshCw className="h-3 w-3" />
            </Button>
          )}
          
          {/* Dismiss button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => dismissError(error.id)}
            className="h-6 w-6 p-0"
            title="Fermer"
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </Alert>
  );

  // Don't render anything if no errors
  if (errors.length === 0) {
    return null;
  }

  return (
    <div className={`permission-error-handler ${className}`}>
      {/* Clear all button for multiple errors */}
      {errors.length > 1 && (
        <div className="flex justify-end mb-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={clearAllErrors}
            className="text-xs"
          >
            Tout effacer ({errors.length})
          </Button>
        </div>
      )}
      
      {/* Render errors */}
      <div className={showAsToast ? 'space-y-2' : ''}>
        {errors.map(renderError)}
      </div>
    </div>
  );
}

/**
 * Hook for using permission error handling in components
 */
export function usePermissionErrors() {
  const [currentError, setCurrentError] = useState<OwnershipError | null>(null);

  useEffect(() => {
    const unsubscribe = permissionErrorHandler.addListener((error) => {
      setCurrentError(error);
    });

    return unsubscribe;
  }, []);

  const clearError = useCallback(() => {
    setCurrentError(null);
  }, []);

  return {
    currentError,
    clearError,
    hasError: currentError !== null
  };
}

/**
 * Simplified error display component for inline use
 */
export function InlinePermissionError({ 
  error, 
  onDismiss, 
  className = '' 
}: { 
  error: OwnershipError | null; 
  onDismiss?: () => void;
  className?: string;
}) {
  if (!error) return null;

  return (
    <Alert variant="destructive" className={`${className}`}>
      <AlertTriangle className="h-4 w-4" />
      <AlertDescription className="flex items-center justify-between">
        <span>{error.userMessage}</span>
        {onDismiss && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onDismiss}
            className="h-6 w-6 p-0 ml-2"
          >
            <X className="h-3 w-3" />
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}