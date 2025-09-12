import React from 'react';
import { Button } from '@/components/ui/button';
import { Edit, Trash2, Settings } from 'lucide-react';
import { PermissionTooltip, usePermissionScenario, createPermissionTooltip } from '@/components/shared/document-management/permission-tooltip';
import type { Document, DocumentPermissions } from '@/lib/types';

/**
 * Example component demonstrating various uses of PermissionTooltip
 */
export function PermissionTooltipExamples() {
  // Mock data for examples
  const mockDocument: Document = {
    id: 'doc-1',
    name: 'Example Document.pdf',
    category: 'Contrat',
    uploadedAt: '2024-01-15T10:30:00Z',
    uploadedBy: 'other-user-id',
    uploadedByUser: {
      id: 'other-user-id',
      name: 'John Doe',
      email: 'john.doe@example.com',
      role:'st'
    }
  };

  const ownerPermissions: DocumentPermissions = {
    canEdit: true,
    canDelete: true,
    canView: true,
    isOwner: true,
    isAdmin: false,
  };

  const nonOwnerPermissions: DocumentPermissions = {
    canEdit: false,
    canDelete: false,
    canView: true,
    isOwner: false,
    isAdmin: false,
  };

  const adminPermissions: DocumentPermissions = {
    canEdit: true,
    canDelete: true,
    canView: true,
    isOwner: false,
    isAdmin: true,
  };

  return (
    <div className="p-6 space-y-8">
      <h2 className="text-2xl font-bold mb-4">PermissionTooltip Examples</h2>

      {/* Example 1: Basic ownership required tooltip */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">1. Basic Ownership Required Tooltip</h3>
        <div className="flex gap-2">
          <PermissionTooltip scenario="ownership_required">
            <Button disabled variant="ghost" size="sm">
              <Edit className="h-4 w-4 mr-2" />
              Edit (Disabled)
            </Button>
          </PermissionTooltip>
          
          <PermissionTooltip scenario="ownership_required">
            <Button disabled variant="ghost" size="sm">
              <Trash2 className="h-4 w-4 mr-2" />
              Delete (Disabled)
            </Button>
          </PermissionTooltip>
        </div>
      </section>

      {/* Example 2: Admin override tooltip */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">2. Admin Override Tooltip</h3>
        <div className="flex gap-2">
          <PermissionTooltip scenario="admin_override" permissions={adminPermissions}>
            <Button variant="ghost" size="sm" className="relative">
              <Settings className="h-4 w-4 mr-2" />
              Admin Action
              <span className="absolute -top-1 -right-1 h-3 w-3 bg-orange-500 rounded-full" />
            </Button>
          </PermissionTooltip>
        </div>
      </section>

      {/* Example 3: Authentication required tooltip */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">3. Authentication Required Tooltip</h3>
        <div className="flex gap-2">
          <PermissionTooltip scenario="authentication_required">
            <Button disabled variant="ghost" size="sm">
              <Edit className="h-4 w-4 mr-2" />
              Login Required
            </Button>
          </PermissionTooltip>
        </div>
      </section>

      {/* Example 4: Custom message tooltip */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">4. Custom Message Tooltip</h3>
        <div className="flex gap-2">
          <PermissionTooltip 
            scenario="custom" 
            customMessage="This document is currently locked for editing by another user"
          >
            <Button disabled variant="ghost" size="sm">
              <Edit className="h-4 w-4 mr-2" />
              Locked Document
            </Button>
          </PermissionTooltip>
        </div>
      </section>

      {/* Example 5: Using usePermissionScenario hook */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">5. Dynamic Scenario Detection</h3>
        <div className="flex gap-2">
          <DynamicTooltipExample 
            permissions={nonOwnerPermissions} 
            isAuthenticated={true} 
            actionType="edit"
            label="Non-owner Edit"
          />
          <DynamicTooltipExample 
            permissions={adminPermissions} 
            isAuthenticated={true} 
            actionType="delete"
            label="Admin Delete"
          />
          <DynamicTooltipExample 
            permissions={null} 
            isAuthenticated={false} 
            actionType="edit"
            label="Unauthenticated"
          />
        </div>
      </section>

      {/* Example 6: Using createPermissionTooltip utility */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">6. Tooltip Factory Function</h3>
        <div className="flex gap-2">
          <TooltipFactoryExample permissions={nonOwnerPermissions} />
        </div>
      </section>

      {/* Example 7: Conditional tooltip display */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">7. Conditional Tooltip Display</h3>
        <div className="flex gap-2">
          <PermissionTooltip 
            scenario="ownership_required" 
            show={!ownerPermissions.canEdit}
          >
            <Button variant="ghost" size="sm">
              <Edit className="h-4 w-4 mr-2" />
              Owner Can Edit (No Tooltip)
            </Button>
          </PermissionTooltip>
          
          <PermissionTooltip 
            scenario="ownership_required" 
            show={!nonOwnerPermissions.canEdit}
          >
            <Button disabled variant="ghost" size="sm">
              <Edit className="h-4 w-4 mr-2" />
              Non-owner Cannot Edit (Has Tooltip)
            </Button>
          </PermissionTooltip>
        </div>
      </section>
    </div>
  );
}

/**
 * Example component using usePermissionScenario hook
 */
function DynamicTooltipExample({ 
  permissions, 
  isAuthenticated, 
  actionType, 
  label 
}: {
  permissions: DocumentPermissions | null;
  isAuthenticated: boolean;
  actionType: 'edit' | 'delete' | 'view';
  label: string;
}) {
  const scenario = usePermissionScenario(permissions, isAuthenticated, actionType);
  const canPerformAction = permissions?.canEdit || permissions?.canDelete || false;

  return (
    <PermissionTooltip scenario={scenario} permissions={permissions || undefined}>
      <Button 
        disabled={!canPerformAction} 
        variant="ghost" 
        size="sm"
      >
        <Edit className="h-4 w-4 mr-2" />
        {label}
      </Button>
    </PermissionTooltip>
  );
}

/**
 * Example component using createPermissionTooltip factory
 */
function TooltipFactoryExample({ permissions }: { permissions: DocumentPermissions }) {
  const EditTooltip = createPermissionTooltip(permissions, true, 'edit', {
    side: 'bottom',
    align: 'start'
  });

  const DeleteTooltip = createPermissionTooltip(permissions, true, 'delete', {
    side: 'top',
    align: 'center'
  });

  return (
    <>
      <EditTooltip>
        <Button disabled={!permissions.canEdit} variant="ghost" size="sm">
          <Edit className="h-4 w-4 mr-2" />
          Factory Edit
        </Button>
      </EditTooltip>
      
      <DeleteTooltip>
        <Button disabled={!permissions.canDelete} variant="ghost" size="sm">
          <Trash2 className="h-4 w-4 mr-2" />
          Factory Delete
        </Button>
      </DeleteTooltip>
    </>
  );
}

/**
 * Example of integrating PermissionTooltip with existing document list items
 */
export function DocumentListItemWithTooltips({ 
  document, 
  permissions 
}: { 
  document: Document; 
  permissions: DocumentPermissions;
}) {
  return (
    <div className="flex items-center justify-between p-4 border rounded-lg">
      <div>
        <h4 className="font-medium">{document.name}</h4>
        <p className="text-sm text-gray-500">Category: {document.category}</p>
      </div>
      
      <div className="flex gap-1">
        {/* View action - always available */}
        <Button variant="ghost" size="sm">
          View
        </Button>
        
        {/* Edit action with tooltip */}
        <PermissionTooltip 
          scenario={permissions.canEdit ? 'admin_override' : 'ownership_required'}
          permissions={permissions}
          show={!permissions.canEdit || (permissions.isAdmin && !permissions.isOwner)}
        >
          <Button 
            disabled={!permissions.canEdit}
            variant="ghost" 
            size="sm"
          >
            <Edit className="h-4 w-4" />
          </Button>
        </PermissionTooltip>
        
        {/* Delete action with tooltip */}
        <PermissionTooltip 
          scenario={permissions.canDelete ? 'admin_override' : 'ownership_required'}
          permissions={permissions}
          show={!permissions.canDelete || (permissions.isAdmin && !permissions.isOwner)}
        >
          <Button 
            disabled={!permissions.canDelete}
            variant="ghost" 
            size="sm"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </PermissionTooltip>
      </div>
    </div>
  );
}