import React from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { DocumentPermissions } from '@/lib/types';

/**
 * Permission scenario types for different tooltip messages
 */
export type PermissionScenario =
  | 'ownership_required'
  | 'admin_override'
  | 'authentication_required'
  | 'read_only_mode'
  | 'general_permission_denied'
  | 'custom';

/**
 * Props for the PermissionTooltip component
 */
export interface PermissionTooltipProps {
  /**
   * The child element that will trigger the tooltip on hover
   */
  children: React.ReactNode;

  /**
   * The permission scenario to determine the tooltip message
   */
  scenario: PermissionScenario;

  /**
   * Custom message to display (used when scenario is 'custom')
   */
  customMessage?: string;

  /**
   * Document permissions object for context-aware messages
   */
  permissions?: DocumentPermissions;

  /**
   * Whether to show the tooltip (defaults to true)
   */
  show?: boolean;

  /**
   * Additional CSS classes for the tooltip content
   */
  className?: string;

  /**
   * Tooltip placement side
   */
  side?: 'top' | 'right' | 'bottom' | 'left';

  /**
   * Tooltip alignment
   */
  align?: 'start' | 'center' | 'end';
}

/**
 * Get the appropriate tooltip message based on the permission scenario
 */
function getTooltipMessage(
  scenario: PermissionScenario,
  customMessage?: string,
  permissions?: DocumentPermissions
): string {
  switch (scenario) {
    case 'ownership_required':
      return 'Vous ne pouvez modifier que les documents que vous avez téléchargés';

    case 'admin_override':
      return "Action d’administrateur - Document appartenant à un autre utilisateur";

    case 'authentication_required':
      return 'Vous devez être connecté pour effectuer cette action';

    case 'read_only_mode':
      return 'Action désactivée en mode lecture seule (rôle Auditeur)';

    case 'general_permission_denied':
      return "Vous n’avez pas les permissions nécessaires pour cette action";

    case 'custom':
      return customMessage || 'Action non autorisée';

    default:
      return 'Action non autorisée';
  }
}

/**
 * PermissionTooltip component that displays contextual messages for disabled actions
 *
 * This component wraps any child element and shows a tooltip on hover explaining
 * why certain actions are disabled based on document ownership and user permissions.
 *
 * @example
 * ```tsx
 * <PermissionTooltip scenario="ownership_required">
 *   <Button disabled>Edit Document</Button>
 * </PermissionTooltip>
 * ```
 *
 * @example
 * ```tsx
 * <PermissionTooltip
 *   scenario="custom"
 *   customMessage="This document is locked for editing"
 * >
 *   <Button disabled>Edit Document</Button>
 * </PermissionTooltip>
 * ```
 */
export function PermissionTooltip({
  children,
  scenario,
  customMessage,
  permissions,
  show = true,
  className,
  side = 'top',
  align = 'center',
}: PermissionTooltipProps) {
  // Don't render tooltip if show is false
  if (!show) {
    return <>{children}</>;
  }

  const message = getTooltipMessage(scenario, customMessage, permissions);

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-block">{children}</span>
        </TooltipTrigger>
        <TooltipContent side={side} align={align} className={className}>
          <p>{message}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/**
 * Hook to determine the appropriate permission scenario based on permissions and user state
 */
/** Which permission message applies. A plain function (no hook inside), so it can be called anywhere. */
export function getPermissionScenario(
  permissions: DocumentPermissions | null,
  isAuthenticated: boolean,
  actionType: 'edit' | 'delete' | 'view'
): PermissionScenario {
  // If user is not authenticated
  if (!isAuthenticated) {
    return 'authentication_required';
  }

  // If no permissions object is available
  if (!permissions) {
    return 'general_permission_denied';
  }

  // If user is in read-only mode (Auditor)
  if (permissions.isAuditor) {
    return 'read_only_mode';
  }

  // If user is admin but not owner (admin override scenario)
  if (permissions.isAdmin && !permissions.isOwner) {
    return 'admin_override';
  }

  // If action is not allowed due to ownership
  if (actionType === 'edit' && !permissions.canEdit) {
    return 'ownership_required';
  }

  if (actionType === 'delete' && !permissions.canDelete) {
    return 'ownership_required';
  }

  if (actionType === 'view' && !permissions.canView) {
    return 'general_permission_denied';
  }

  // Default fallback
  return 'general_permission_denied';
}

/**
 * Utility function to create a permission tooltip for a specific action
 */
export function createPermissionTooltip(
  permissions: DocumentPermissions | null,
  isAuthenticated: boolean,
  actionType: 'edit' | 'delete' | 'view',
  customProps?: Partial<PermissionTooltipProps>
) {
  const scenario = getPermissionScenario(permissions, isAuthenticated, actionType);

  return function PermissionTooltipWrapper({ children }: { children: React.ReactNode }) {
    return (
      <PermissionTooltip scenario={scenario} permissions={permissions || undefined} {...customProps}>
        {children}
      </PermissionTooltip>
    );
  };
}

/** @deprecated not a hook: use getPermissionScenario */
export const usePermissionScenario = getPermissionScenario;
