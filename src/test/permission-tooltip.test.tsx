import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PermissionTooltip, usePermissionScenario, createPermissionTooltip } from '@/components/shared/document-management/permission-tooltip';
import type { DocumentPermissions } from '@/lib/types';

// Mock the tooltip components
vi.mock('@/components/ui/tooltip', () => ({
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Tooltip: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TooltipTrigger: ({ children, asChild }: { children: React.ReactNode; asChild?: boolean }) => 
    asChild ? children : <div>{children}</div>,
  TooltipContent: ({ children }: { children: React.ReactNode }) => <div data-testid="tooltip-content">{children}</div>,
}));

const mockPermissions: DocumentPermissions = {
  canEdit: false,
  canDelete: false,
  canView: true,
  isOwner: false,
  isAdmin: false,
};

const mockAdminPermissions: DocumentPermissions = {
  canEdit: true,
  canDelete: true,
  canView: true,
  isOwner: false,
  isAdmin: true,
};

describe('PermissionTooltip', () => {

  it('should render children without tooltip when show is false', () => {
    render(
      <PermissionTooltip scenario="ownership_required" show={false}>
        <button>Test Button</button>
      </PermissionTooltip>
    );

    expect(screen.getByRole('button', { name: 'Test Button' })).toBeInTheDocument();
    expect(screen.queryByTestId('tooltip-content')).not.toBeInTheDocument();
  });

  it('should render tooltip with ownership required message', () => {
    render(
      <PermissionTooltip scenario="ownership_required" permissions={mockPermissions}>
        <button>Test Button</button>
      </PermissionTooltip>
    );

    expect(screen.getByRole('button', { name: 'Test Button' })).toBeInTheDocument();
    expect(screen.getByTestId('tooltip-content')).toBeInTheDocument();
    expect(screen.getByText('Vous ne pouvez modifier que les documents que vous avez téléchargés')).toBeInTheDocument();
  });

  it('should render tooltip with admin override message', () => {
    render(
      <PermissionTooltip scenario="admin_override" permissions={mockAdminPermissions}>
        <button>Test Button</button>
      </PermissionTooltip>
    );

    expect(screen.getByTestId('tooltip-content')).toBeInTheDocument();
    expect(screen.getByText('Action d\'administrateur - Document appartenant à un autre utilisateur')).toBeInTheDocument();
  });

  it('should render tooltip with authentication required message', () => {
    render(
      <PermissionTooltip scenario="authentication_required">
        <button>Test Button</button>
      </PermissionTooltip>
    );

    expect(screen.getByTestId('tooltip-content')).toBeInTheDocument();
    expect(screen.getByText('Vous devez être connecté pour effectuer cette action')).toBeInTheDocument();
  });

  it('should render tooltip with general permission denied message', () => {
    render(
      <PermissionTooltip scenario="general_permission_denied">
        <button>Test Button</button>
      </PermissionTooltip>
    );

    expect(screen.getByTestId('tooltip-content')).toBeInTheDocument();
    expect(screen.getByText('Vous n\'avez pas les permissions nécessaires pour cette action')).toBeInTheDocument();
  });

  it('should render tooltip with custom message', () => {
    const customMessage = 'This is a custom permission message';
    
    render(
      <PermissionTooltip scenario="custom" customMessage={customMessage}>
        <button>Test Button</button>
      </PermissionTooltip>
    );

    expect(screen.getByTestId('tooltip-content')).toBeInTheDocument();
    expect(screen.getByText(customMessage)).toBeInTheDocument();
  });

  it('should use default message for custom scenario without customMessage', () => {
    render(
      <PermissionTooltip scenario="custom">
        <button>Test Button</button>
      </PermissionTooltip>
    );

    expect(screen.getByTestId('tooltip-content')).toBeInTheDocument();
    expect(screen.getByText('Action non autorisée')).toBeInTheDocument();
  });
});

describe('usePermissionScenario', () => {
  it('should return authentication_required when user is not authenticated', () => {
    const scenario = usePermissionScenario(mockPermissions, false, 'edit');
    expect(scenario).toBe('authentication_required');
  });

  it('should return general_permission_denied when permissions is null', () => {
    const scenario = usePermissionScenario(null, true, 'edit');
    expect(scenario).toBe('general_permission_denied');
  });

  it('should return admin_override when user is admin but not owner', () => {
    const scenario = usePermissionScenario(mockAdminPermissions, true, 'edit');
    expect(scenario).toBe('admin_override');
  });

  it('should return ownership_required when edit action is not allowed', () => {
    const scenario = usePermissionScenario(mockPermissions, true, 'edit');
    expect(scenario).toBe('ownership_required');
  });

  it('should return ownership_required when delete action is not allowed', () => {
    const scenario = usePermissionScenario(mockPermissions, true, 'delete');
    expect(scenario).toBe('ownership_required');
  });

  it('should return general_permission_denied when view action is not allowed', () => {
    const noViewPermissions: DocumentPermissions = {
      ...mockPermissions,
      canView: false,
    };
    const scenario = usePermissionScenario(noViewPermissions, true, 'view');
    expect(scenario).toBe('general_permission_denied');
  });
});

describe('createPermissionTooltip', () => {
  it('should create a tooltip wrapper component', () => {
    const TooltipWrapper = createPermissionTooltip(mockPermissions, true, 'edit');
    
    render(
      <TooltipWrapper>
        <button>Test Button</button>
      </TooltipWrapper>
    );

    expect(screen.getByRole('button', { name: 'Test Button' })).toBeInTheDocument();
    expect(screen.getByTestId('tooltip-content')).toBeInTheDocument();
  });

  it('should apply custom props to the tooltip wrapper', () => {
    const TooltipWrapper = createPermissionTooltip(
      mockPermissions, 
      true, 
      'edit',
      { side: 'bottom', align: 'start' }
    );
    
    render(
      <TooltipWrapper>
        <button>Test Button</button>
      </TooltipWrapper>
    );

    expect(screen.getByRole('button', { name: 'Test Button' })).toBeInTheDocument();
    expect(screen.getByTestId('tooltip-content')).toBeInTheDocument();
  });
});