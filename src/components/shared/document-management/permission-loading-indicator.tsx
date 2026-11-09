import React from 'react';
import { Loader2, Shield, AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface PermissionLoadingIndicatorProps {
  isLoading: boolean;
  hasError?: boolean;
  errorMessage?: string;
  variant?: 'inline' | 'badge' | 'overlay';
  className?: string;
  children?: React.ReactNode;
}

/**
 * Component that shows loading state for permission checks
 * Can be used inline, as a badge, or as an overlay
 */
export function PermissionLoadingIndicator({
  isLoading,
  hasError = false,
  errorMessage,
  variant = 'inline',
  className,
  children,
}: PermissionLoadingIndicatorProps) {
  if (!isLoading && !hasError) {
    return <>{children}</>;
  }

  const renderContent = () => {
    if (hasError) {
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex items-center gap-1 text-destructive">
                <AlertTriangle className="h-3 w-3" />
                {variant !== 'inline' && <span className="text-xs">Erreur</span>}
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <p>{errorMessage || 'Erreur lors de la vérification des permissions'}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      );
    }

    if (isLoading) {
      return (
        <div className="flex items-center gap-1 text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          {variant !== 'inline' && <span className="text-xs">Vérification…</span>}
        </div>
      );
    }

    return null;
  };

  switch (variant) {
    case 'badge':
      return (
        <Badge variant={hasError ? 'destructive' : 'secondary'} className={cn('flex items-center gap-1', className)}>
          {renderContent()}
        </Badge>
      );

    case 'overlay':
      return (
        <div className={cn('relative', className)}>
          {children}
          {(isLoading || hasError) && (
            <div /* design-token-ignore: a see-through loading veil */ className="absolute inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center rounded">
              {renderContent()}
            </div>
          )}
        </div>
      );

    case 'inline':
    default:
      return (
        <div className={cn('flex items-center gap-2', className)}>
          {children}
          {renderContent()}
        </div>
      );
  }
}

/**
 * Specialized component for showing permission validation status
 */
interface PermissionValidationStatusProps {
  isValidating: boolean;
  hasPermission?: boolean;
  isAdmin?: boolean;
  errorMessage?: string;
  className?: string;
}

export function PermissionValidationStatus({
  isValidating,
  hasPermission,
  isAdmin = false,
  errorMessage,
  className,
}: PermissionValidationStatusProps) {
  if (isValidating) {
    return (
      <div className={cn('flex items-center gap-1 text-muted-foreground', className)}>
        <Loader2 className="h-3 w-3 animate-spin" />
        <span className="text-xs">Vérification des permissions…</span>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className={cn('flex items-center gap-1 text-destructive', className)}>
              <AlertTriangle className="h-3 w-3" />
              <span className="text-xs">Erreur de permission</span>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>{errorMessage}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  if (hasPermission === false) {
    return (
      <div className={cn('flex items-center gap-1 text-muted-foreground', className)}>
        <Shield className="h-3 w-3" />
        <span className="text-xs">Accès restreint</span>
      </div>
    );
  }

  if (hasPermission === true && isAdmin) {
    return (
      <div className={cn('flex items-center gap-1 text-warning-text', className)}>
        <Shield className="h-3 w-3" />
        <span className="text-xs">Accès administrateur</span>
      </div>
    );
  }

  return null;
}
