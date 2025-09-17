import React from 'react';
import { Shield } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface AdminIndicatorProps {
  /** Whether to show the indicator */
  show?: boolean;
  /** Size variant of the indicator */
  size?: 'sm' | 'md' | 'lg';
  /** Position variant for different contexts */
  variant?: 'badge' | 'icon' | 'overlay';
  /** Custom className */
  className?: string;
  /** Custom tooltip message */
  tooltipMessage?: string;
  /** Whether this is for a destructive action */
  destructive?: boolean;
}

/**
 * Admin indicator component that shows when admin privileges are being used
 */
export function AdminIndicator({
  show = true,
  size = 'sm',
  variant = 'icon',
  className,
  tooltipMessage = "Action d'administrateur - Document appartenant à un autre utilisateur",
  destructive = false
}: AdminIndicatorProps) {
  if (!show) return null;

  const sizeClasses = {
    sm: 'h-3 w-3',
    md: 'h-4 w-4',
    lg: 'h-5 w-5'
  };

  const colorClasses = destructive 
    ? 'text-red-500' 
    : 'text-orange-500';

  const baseClasses = cn(
    sizeClasses[size],
    colorClasses,
    className
  );

  const indicator = <Shield className={baseClasses} data-testid="admin-indicator" />;

  if (variant === 'badge') {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className={cn(
              "inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium",
              destructive 
                ? "bg-red-50 text-red-700 border border-red-200" 
                : "bg-orange-50 text-orange-700 border border-orange-200",
              className
            )}>
              {indicator}
              <span>Admin</span>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>{tooltipMessage}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  if (variant === 'overlay') {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className={cn(
              "absolute -top-0.5 -right-0.5 z-10",
              className
            )}>
              {indicator}
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>{tooltipMessage}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  // Default icon variant
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">
            {indicator}
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <p>{tooltipMessage}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/**
 * Hook to determine when to show admin indicators
 */
export function useAdminIndicator(isAdmin: boolean, isOwner: boolean) {
  const shouldShow = isAdmin && !isOwner;
  
  return {
    shouldShow,
    props: {
      show: shouldShow
    }
  };
}