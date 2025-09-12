import React from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Eye, Download, Settings, Edit, Trash2, MoreVertical, RotateCcw, Shield, Loader2 } from 'lucide-react';
import { useDocumentPermissions, useCurrentUser } from '@/lib/document-ownership-context';
import { PermissionTooltip, usePermissionScenario } from './permission-tooltip';
import { AdminOverrideDialog, useAdminOverrideDialog } from './admin-override-dialog';
import { AdminIndicator } from './admin-indicator';
import type { DocumentActionsProps } from './types';

/**
 * Document action buttons component with ownership-based conditional rendering
 */
export function DocumentActions({
  document,
  managementMode,
  permissions: providedPermissions,
  showAdminWarnings = true,
  loadingStates,
  onView,
  onDownload,
  onEditMetadata,
  onUpdateFile,
  onDelete
}: DocumentActionsProps) {
  // Use provided permissions or calculate them from context
  const calculatedPermissions = useDocumentPermissions(document);
  const permissions = providedPermissions || calculatedPermissions;
  
  const isDownloadDisabled = !document.id && (!document.url || document.url === '#');
  
  // Admin override dialog state
  const adminDialog = useAdminOverrideDialog();
  
  // Helper function to create admin override confirmation
  const handleAdminAction = (action: () => void, actionName: string, actionDescription?: string, destructive?: boolean) => {
    if (permissions.isAdmin && !permissions.isOwner && showAdminWarnings) {
      adminDialog.showDialog(document, actionName, action, {
        actionDescription,
        destructive
      });
    } else {
      action();
    }
  };
  
  // Get current user for permission scenario calculation
  const currentUser = useCurrentUser();
  const isAuthenticated = !!currentUser;

  // Helper function to render action button with tooltip for disabled state
  const renderActionButton = (
    icon: React.ReactNode,
    onClick: () => void,
    ariaLabel: string,
    title: string,
    className: string,
    canPerformAction: boolean,
    actionType: 'edit' | 'delete',
    actionName?: string
  ) => {
    const handleClick = () => {
      if (actionName && permissions.isAdmin && !permissions.isOwner) {
        handleAdminAction(onClick, actionName, actionName, actionType === 'delete');
      } else {
        onClick();
      }
    };

    // Check if this specific action is loading
    const isActionLoading = loadingStates?.isPerformingAction && loadingStates?.actionType === actionType;
    const isPermissionLoading = loadingStates?.isCheckingPermissions;
    const isLoading = isActionLoading || isPermissionLoading;

    // Determine the appropriate permission scenario for tooltip
    const permissionScenario = usePermissionScenario(permissions, isAuthenticated, actionType);

    if (!canPerformAction && !isPermissionLoading) {
      return (
        <PermissionTooltip 
          scenario={permissionScenario}
          permissions={permissions}
        >
          <Button
            variant="ghost"
            size="icon"
            disabled
            className="h-6 w-6 p-0 opacity-30 cursor-not-allowed"
            aria-label={`${ariaLabel} (non autorisé)`}
          >
            {icon}
          </Button>
        </PermissionTooltip>
      );
    }

    const buttonElement = (
      <Button
        variant="ghost"
        size="icon"
        onClick={handleClick}
        disabled={isLoading}
        className={className}
        aria-label={isLoading ? `${ariaLabel} (en cours...)` : ariaLabel}
        title={isLoading ? "Opération en cours..." : title}
      >
        {permissions.isAdmin && !permissions.isOwner && showAdminWarnings && !isLoading && (
          <AdminIndicator 
            variant="overlay" 
            size="sm" 
            destructive={actionType === 'delete'}
            className="-top-0.5 -right-0.5"
          />
        )}
        {isLoading ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : icon}
      </Button>
    );

    // Show admin warning tooltip if applicable
    if (permissions.isAdmin && !permissions.isOwner && showAdminWarnings) {
      return (
        <PermissionTooltip scenario="admin_override" permissions={permissions}>
          <span className="relative inline-block">
            {buttonElement}
          </span>
        </PermissionTooltip>
      );
    }

    return buttonElement;
  };

  return (
    <>
      <AdminOverrideDialog {...adminDialog.dialogProps} />
      <div 
        className="flex items-center gap-0.5 opacity-100 transition-opacity duration-200"
        role="toolbar"
        aria-label={`Actions pour le document ${document.name}`}
      >
      {/* View and Download - Available in view and overview modes */}
      {(managementMode === 'view' || managementMode === 'overview') && (
        <>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onView(document)}
            disabled={loadingStates?.isPerformingAction && loadingStates?.actionType === 'view'}
            className="h-6 w-6 p-0 hover:bg-blue-100 focus:bg-blue-100"
            aria-label={`Consulter ${document.name} dans un nouvel onglet`}
            title="Consulter le document"
          >
            {loadingStates?.isPerformingAction && loadingStates?.actionType === 'view' ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <Eye className="h-3 w-3" aria-hidden="true" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDownload(document)}
            disabled={isDownloadDisabled || (loadingStates?.isPerformingAction && loadingStates?.actionType === 'download')}
            className="h-6 w-6 p-0 hover:bg-green-100 focus:bg-green-100 disabled:opacity-50"
            aria-label={`Télécharger ${document.name}`}
          >
            {loadingStates?.isPerformingAction && loadingStates?.actionType === 'download' ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3 w-3" aria-hidden="true" />
            )}
          </Button>
        </>
      )}

      {/* Edit actions - Available in edit and overview modes with permission check */}
      {(managementMode === 'edit' || managementMode === 'overview') && (
        <>
          {renderActionButton(
            <Settings className="h-3 w-3" aria-hidden="true" />,
            () => onEditMetadata(document),
            `Paramètres de ${document.name}`,
            "Modifier les paramètres du document",
            "h-6 w-6 p-0 hover:bg-blue-100 focus:bg-blue-100",
            permissions.canEdit,
            "edit",
            "Modifier les paramètres du document"
          )}
          {renderActionButton(
            <RotateCcw className="h-3 w-3" aria-hidden="true" />,
            () => onUpdateFile(document),
            `Remplacer le fichier ${document.name}`,
            "Remplacer le fichier",
            "h-6 w-6 p-0 hover:bg-orange-100 focus:bg-orange-100",
            permissions.canEdit,
            "edit",
            "Remplacer le fichier du document"
          )}
        </>
      )}

      {/* Delete action - Available in delete and overview modes with permission check */}
      {(managementMode === 'delete' || managementMode === 'overview') && 
        renderActionButton(
          <Trash2 className="h-3 w-3" aria-hidden="true" />,
          () => onDelete(document),
          `Supprimer ${document.name}`,
          "Supprimer le document",
          "h-6 w-6 p-0 text-destructive hover:text-destructive hover:bg-red-100 focus:bg-red-100",
          permissions.canDelete,
          "delete",
          "Supprimer définitivement le document"
        )
      }

      {/* More actions dropdown - Only in overview mode */}
      {managementMode === 'overview' && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 p-0 hover:bg-gray-100 focus:bg-gray-100"
              aria-label={`Plus d'actions pour ${document.name}`}
            >
              <MoreVertical className="h-3 w-3" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem 
              onClick={() => onView(document)}
              disabled={loadingStates?.isPerformingAction && loadingStates?.actionType === 'view'}
              title="Consulter le document"
            >
              {loadingStates?.isPerformingAction && loadingStates?.actionType === 'view' ? (
                <Loader2 className="h-3 w-3 mr-2 animate-spin" aria-hidden="true" />
              ) : (
                <Eye className="h-3 w-3 mr-2" aria-hidden="true" />
              )}
              Consulter (nouvel onglet)
            </DropdownMenuItem>
            <DropdownMenuItem 
              onClick={() => onDownload(document)}
              disabled={isDownloadDisabled || (loadingStates?.isPerformingAction && loadingStates?.actionType === 'download')}
            >
              {loadingStates?.isPerformingAction && loadingStates?.actionType === 'download' ? (
                <Loader2 className="h-3 w-3 mr-2 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3 w-3 mr-2" aria-hidden="true" />
              )}
              Télécharger
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <PermissionTooltip 
              scenario={usePermissionScenario(permissions, isAuthenticated, 'edit')}
              permissions={permissions}
              show={!permissions.canEdit}
            >
              <DropdownMenuItem 
                onClick={() => handleAdminAction(() => onEditMetadata(document), "Modification des paramètres", "Modifier les paramètres du document")}
                disabled={!permissions.canEdit}
                className={!permissions.canEdit ? "opacity-50 cursor-not-allowed" : ""}
              >
                <Settings className="h-3 w-3 mr-2" aria-hidden="true" />
                Paramètres du document
                {permissions.isAdmin && !permissions.isOwner && permissions.canEdit && (
                  <AdminIndicator size="sm" className="ml-auto" />
                )}
              </DropdownMenuItem>
            </PermissionTooltip>
            <PermissionTooltip 
              scenario={usePermissionScenario(permissions, isAuthenticated, 'edit')}
              permissions={permissions}
              show={!permissions.canEdit}
            >
              <DropdownMenuItem 
                onClick={() => handleAdminAction(() => onUpdateFile(document), "Remplacement du fichier", "Remplacer le fichier du document")}
                disabled={!permissions.canEdit}
                className={!permissions.canEdit ? "opacity-50 cursor-not-allowed" : ""}
              >
                <RotateCcw className="h-3 w-3 mr-2" aria-hidden="true" />
                Remplacer le fichier
                {permissions.isAdmin && !permissions.isOwner && permissions.canEdit && (
                  <AdminIndicator size="sm" className="ml-auto" />
                )}
              </DropdownMenuItem>
            </PermissionTooltip>
            <DropdownMenuSeparator />
            <PermissionTooltip 
              scenario={usePermissionScenario(permissions, isAuthenticated, 'delete')}
              permissions={permissions}
              show={!permissions.canDelete}
            >
              <DropdownMenuItem 
                onClick={() => handleAdminAction(() => onDelete(document), "Suppression", "Supprimer définitivement le document", true)}
                disabled={!permissions.canDelete}
                className={`${!permissions.canDelete ? "opacity-50 cursor-not-allowed" : "text-destructive focus:text-destructive focus:bg-red-50"}`}
              >
                <Trash2 className="h-3 w-3 mr-2" aria-hidden="true" />
                Supprimer
                {permissions.isAdmin && !permissions.isOwner && permissions.canDelete && (
                  <AdminIndicator size="sm" destructive className="ml-auto" />
                )}
              </DropdownMenuItem>
            </PermissionTooltip>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      </div>
    </>
  );
}