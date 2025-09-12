/**
 * Smooth UI transitions for optimistic document operations
 * 
 * This module provides transition components and utilities for creating
 * smooth visual feedback during optimistic updates and rollbacks.
 */

import React, { useState, useEffect } from 'react';
import { CheckCircle, XCircle, Loader2, AlertTriangle, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface OptimisticTransitionProps {
  /**
   * Whether the item is in an optimistic state
   */
  isOptimistic: boolean;
  
  /**
   * Whether the operation is currently loading
   */
  isLoading: boolean;
  
  /**
   * Whether the operation failed and was rolled back
   */
  wasRolledBack?: boolean;
  
  /**
   * The type of operation being performed
   */
  operation?: 'delete' | 'update' | 'upload' | 'replace';
  
  /**
   * Children to render with transition effects
   */
  children: React.ReactNode;
  
  /**
   * Additional CSS classes
   */
  className?: string;
  
  /**
   * Callback when rollback animation completes
   */
  onRollbackComplete?: () => void;
}

/**
 * Wrapper component that provides smooth transitions for optimistic operations
 */
export function OptimisticTransition({
  isOptimistic,
  isLoading,
  wasRolledBack = false,
  operation = 'update',
  children,
  className,
  onRollbackComplete
}: OptimisticTransitionProps) {
  const [showRollbackEffect, setShowRollbackEffect] = useState(false);
  
  useEffect(() => {
    if (wasRolledBack) {
      setShowRollbackEffect(true);
      const timer = setTimeout(() => {
        setShowRollbackEffect(false);
        onRollbackComplete?.();
      }, 2000);
      
      return () => clearTimeout(timer);
    }
  }, [wasRolledBack, onRollbackComplete]);
  

  
  return (
    <div
      className={cn(
        "relative transition-all duration-200",
        isOptimistic && "ring-2 ring-blue-200 ring-opacity-50 opacity-70 scale-98",
        showRollbackEffect && "ring-2 ring-red-200 ring-opacity-50",
        isLoading && "opacity-50 scale-96",
        className
      )}
    >
      {children}
      
      {/* Optimistic state indicator */}
      {isOptimistic && (
        <div className="absolute -top-2 -right-2 z-10 transition-all duration-200">
          <OptimisticStateBadge 
            operation={operation}
            isLoading={isLoading}
            wasRolledBack={showRollbackEffect}
          />
        </div>
      )}
      
      {/* Rollback effect overlay */}
      {showRollbackEffect && (
        <div className="absolute inset-0 bg-red-50 bg-opacity-80 rounded-md flex items-center justify-center z-20 transition-opacity duration-200">
          <div className="flex items-center space-x-2 text-red-600">
            <Undo2 className="h-4 w-4" />
            <span className="text-sm font-medium">Annulé</span>
          </div>
        </div>
      )}
    </div>
  );
}

interface OptimisticStateBadgeProps {
  operation: string;
  isLoading: boolean;
  wasRolledBack: boolean;
}

/**
 * Badge component showing the current state of an optimistic operation
 */
function OptimisticStateBadge({ operation, isLoading, wasRolledBack }: OptimisticStateBadgeProps) {
  if (wasRolledBack) {
    return (
      <Badge variant="destructive" className="animate-pulse">
        <XCircle className="h-3 w-3 mr-1" />
        Échec
      </Badge>
    );
  }
  
  if (isLoading) {
    return (
      <Badge variant="secondary" className="animate-pulse">
        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
        En cours...
      </Badge>
    );
  }
  
  return (
    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
      <CheckCircle className="h-3 w-3 mr-1" />
      Optimiste
    </Badge>
  );
}

interface OptimisticListTransitionProps {
  /**
   * List of items with their optimistic states
   */
  items: Array<{
    id: string;
    isOptimistic?: boolean;
    isLoading?: boolean;
    wasRolledBack?: boolean;
    operation?: 'delete' | 'update' | 'upload' | 'replace';
  }>;
  
  /**
   * Render function for each item
   */
  renderItem: (item: any, index: number) => React.ReactNode;
  
  /**
   * Additional CSS classes for the container
   */
  className?: string;
  
  /**
   * Layout mode for the list
   */
  layout?: 'list' | 'grid';
}

/**
 * Container component for lists with optimistic transitions
 */
export function OptimisticListTransition({
  items,
  renderItem,
  className,
  layout = 'list'
}: OptimisticListTransitionProps) {
  return (
    <div className={cn(
      "space-y-2",
      layout === 'grid' && "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 space-y-0",
      className
    )}>
      {items.map((item, index) => (
        <OptimisticTransition
          key={item.id}
          isOptimistic={item.isOptimistic || false}
          isLoading={item.isLoading || false}
          wasRolledBack={item.wasRolledBack || false}
          operation={item.operation}
        >
          {renderItem(item, index)}
        </OptimisticTransition>
      ))}
    </div>
  );
}

interface ErrorRecoveryAlertProps {
  /**
   * Whether to show the error recovery alert
   */
  show: boolean;
  
  /**
   * The error that occurred
   */
  error?: any;
  
  /**
   * The operation that failed
   */
  operation?: string;
  
  /**
   * Callback to retry the operation
   */
  onRetry?: () => void;
  
  /**
   * Callback to dismiss the alert
   */
  onDismiss?: () => void;
  
  /**
   * Whether retry is available
   */
  canRetry?: boolean;
}

/**
 * Alert component for error recovery with retry functionality
 */
export function ErrorRecoveryAlert({
  show,
  error,
  operation = 'opération',
  onRetry,
  onDismiss,
  canRetry = true
}: ErrorRecoveryAlertProps) {
  if (!show) return null;
  
  const isPermissionError = error?.message?.includes('permission') || 
                           error?.message?.includes('autorisé') ||
                           error?.response?.status === 403;
  
  return (
    <div className="mb-4 transition-all duration-200">
      <Alert variant={isPermissionError ? "destructive" : "default"}>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription className="flex items-center justify-between">
          <div>
            <strong>Échec de l'{operation}</strong>
            <br />
            {isPermissionError 
              ? "Vous n'avez pas les permissions nécessaires pour cette action."
              : error?.message || "Une erreur inattendue s'est produite."
            }
          </div>
          
          <div className="flex space-x-2 ml-4">
            {canRetry && !isPermissionError && onRetry && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRetry}
                className="whitespace-nowrap"
              >
                Réessayer
              </Button>
            )}
            
            {onDismiss && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onDismiss}
                className="whitespace-nowrap"
              >
                Fermer
              </Button>
            )}
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
}

/**
 * Hook for managing error recovery state
 */
export function useErrorRecovery() {
  const [error, setError] = useState<any>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [maxRetries] = useState(3);
  
  const showError = (err: any) => {
    setError(err);
  };
  
  const clearError = () => {
    setError(null);
    setRetryCount(0);
  };
  
  const canRetry = retryCount < maxRetries;
  
  const retry = (operation: () => Promise<any>) => {
    if (!canRetry) return Promise.reject(new Error('Max retries exceeded'));
    
    setRetryCount(prev => prev + 1);
    return operation().catch(err => {
      setError(err);
      throw err;
    });
  };
  
  return {
    error,
    showError,
    clearError,
    retry,
    canRetry,
    retryCount,
    maxRetries
  };
}