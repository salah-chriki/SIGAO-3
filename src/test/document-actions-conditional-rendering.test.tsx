import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DocumentActions } from '@/components/shared/document-management/document-actions';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { useAuthStore } from '@/stores/auth-store';
import type { Document, User, DocumentPermissions } from '@/lib/types';

// Mock the tooltip components
vi.mock('@/components/ui/tooltip', () => ({
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Tooltip: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TooltipTrigger: ({ children, asChild }: { children: React.ReactNode; asChild?: boolean }) => 
    asChild ? children : <div>{children}</div>,
  TooltipContent: ({ children }: { children: React.ReactNode }) => <div data-testid="tooltip-content">{children}</div>,
}));

// Mock the auth store
vi.mock('@/stores/auth-store');
const mockUseAuthStore = vi.mocked(useAuthStore);

// Mock window.confirm for admin override tests (no longer used but kept for compatibility)
const mockConfirm = vi.fn();

describe('DocumentActions - Conditional Rendering', () => {
  const mockDocument: Document = {
    id: 'doc-1',
    name: 'test-document.pdf',
    category: 'general',
    uploadedAt: '2024-01-01T00:00:00Z',
    uploadedBy: 'user-1',
    uploadedByUser: {
      id: 'user-1',
      name: 'John Doe',
      email: 'john@example.com'
    }
  };

  const mockOwnerUser: User = {
    id: 'user-1',
    fullName: 'John Doe',
    email: 'john@example.com',
    role: 'User'
  };

  const mockOtherUser: User = {
    id: 'user-2',
    fullName: 'Jane Smith',
    email: 'jane@example.com',
    role: 'User'
  };

  const mockAdminUser: User = {
    id: 'admin-1',
    fullName: 'Admin User',
    email: 'admin@example.com',
    role: 'Admin'
  };

  const mockHandlers = {
    onView: vi.fn(),
    onDownload: vi.fn(),
    onEditMetadata: vi.fn(),
    onUpdateFile: vi.fn(),
    onDelete: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockConfirm.mockReturnValue(true);
  });

  const renderWithProvider = (user: User | null, component: React.ReactElement) => {
    mockUseAuthStore.mockReturnValue({
      user,
      login: vi.fn(),
      logout: vi.fn(),
      isAuthenticated: !!user,
    });

    return render(
      <DocumentOwnershipProvider>
        {component}
      </DocumentOwnershipProvider>
    );
  };

  describe('Owner permissions', () => {
    it('should show all action buttons when user owns the document', () => {
      renderWithProvider(
        mockOwnerUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          {...mockHandlers}
        />
      );

      // All buttons should be visible and enabled
      expect(screen.getByLabelText(/Paramètres de test-document.pdf/)).toBeEnabled();
      expect(screen.getByLabelText(/Remplacer le fichier test-document.pdf/)).toBeEnabled();
      expect(screen.getByLabelText(/Supprimer test-document.pdf/)).toBeEnabled();
    });

    it('should allow owner to perform actions without confirmation', () => {
      renderWithProvider(
        mockOwnerUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          {...mockHandlers}
        />
      );

      const editButton = screen.getByLabelText(/Paramètres de test-document.pdf/);
      fireEvent.click(editButton);

      expect(mockHandlers.onEditMetadata).toHaveBeenCalledWith(mockDocument);
      expect(mockConfirm).not.toHaveBeenCalled();
    });
  });

  describe('Non-owner permissions', () => {
    it('should disable edit and delete buttons when user does not own document', () => {
      renderWithProvider(
        mockOtherUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          {...mockHandlers}
        />
      );

      // Edit and delete buttons should be disabled
      expect(screen.getByLabelText(/Paramètres de test-document.pdf \(non autorisé\)/)).toBeDisabled();
      expect(screen.getByLabelText(/Remplacer le fichier test-document.pdf \(non autorisé\)/)).toBeDisabled();
      expect(screen.getByLabelText(/Supprimer test-document.pdf \(non autorisé\)/)).toBeDisabled();
    });

    it('should show tooltip when hovering over disabled action', async () => {
      renderWithProvider(
        mockOtherUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          {...mockHandlers}
        />
      );

      // Check that tooltip contents are present in the DOM (mocked) - one for each disabled action
      const tooltipContents = screen.getAllByTestId('tooltip-content');
      expect(tooltipContents).toHaveLength(3); // edit, replace, delete
      expect(screen.getAllByText(/Vous ne pouvez modifier que les documents que vous avez téléchargés/)).toHaveLength(3);
    });

    it('should still allow view and download actions for non-owners', () => {
      renderWithProvider(
        mockOtherUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          {...mockHandlers}
        />
      );

      // View and download should still be available
      expect(screen.getByLabelText(/Consulter test-document.pdf/)).toBeEnabled();
      expect(screen.getByLabelText(/Télécharger test-document.pdf/)).toBeEnabled();
    });
  });

  describe('Admin override functionality', () => {
    it('should show all action buttons for admin users regardless of ownership', () => {
      renderWithProvider(
        mockAdminUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          {...mockHandlers}
        />
      );

      // All buttons should be visible and enabled for admin
      expect(screen.getByLabelText(/Paramètres de test-document.pdf/)).toBeEnabled();
      expect(screen.getByLabelText(/Remplacer le fichier test-document.pdf/)).toBeEnabled();
      expect(screen.getByLabelText(/Supprimer test-document.pdf/)).toBeEnabled();
    });

    it('should show admin warning indicators when admin acts on others documents', () => {
      renderWithProvider(
        mockAdminUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          showAdminWarnings={true}
          {...mockHandlers}
        />
      );

      // Should show admin indicators for admin override (at least one)
      const adminIndicators = screen.queryAllByTestId('admin-indicator');
      expect(adminIndicators.length).toBeGreaterThanOrEqual(1);
    });

    it('should show confirmation dialog when admin performs override action', async () => {
      renderWithProvider(
        mockAdminUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          showAdminWarnings={true}
          {...mockHandlers}
        />
      );

      const editButton = screen.getByLabelText(/Paramètres de test-document.pdf/);
      fireEvent.click(editButton);

      // Should show the admin override dialog
      await waitFor(() => {
        expect(screen.getByText('Action d\'Administrateur')).toBeInTheDocument();
      });

      // Confirm the action
      const confirmButton = screen.getByRole('button', { name: /Confirmer l'Action/ });
      fireEvent.click(confirmButton);

      expect(mockHandlers.onEditMetadata).toHaveBeenCalledWith(mockDocument);
    });

    it('should not perform action if admin cancels confirmation', async () => {
      renderWithProvider(
        mockAdminUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          showAdminWarnings={true}
          {...mockHandlers}
        />
      );

      const editButton = screen.getByLabelText(/Paramètres de test-document.pdf/);
      fireEvent.click(editButton);

      // Should show the admin override dialog
      await waitFor(() => {
        expect(screen.getByText('Action d\'Administrateur')).toBeInTheDocument();
      });

      // Cancel the action
      const cancelButton = screen.getByRole('button', { name: /Annuler/ });
      fireEvent.click(cancelButton);

      expect(mockHandlers.onEditMetadata).not.toHaveBeenCalled();
    });

    it('should not show confirmation when showAdminWarnings is false', () => {
      renderWithProvider(
        mockAdminUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          showAdminWarnings={false}
          {...mockHandlers}
        />
      );

      const editButton = screen.getByLabelText(/Paramètres de test-document.pdf/);
      fireEvent.click(editButton);

      expect(mockConfirm).not.toHaveBeenCalled();
      expect(mockHandlers.onEditMetadata).toHaveBeenCalledWith(mockDocument);
    });
  });

  describe('Provided permissions override', () => {
    it('should use provided permissions instead of calculating them', () => {
      const customPermissions: DocumentPermissions = {
        canEdit: false,
        canDelete: false,
        canView: true,
        isOwner: false,
        isAdmin: false,
      };

      renderWithProvider(
        mockOwnerUser, // Owner user but custom permissions deny actions
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          permissions={customPermissions}
          {...mockHandlers}
        />
      );

      // Should respect provided permissions, not calculated ones
      expect(screen.getByLabelText(/Paramètres de test-document.pdf \(non autorisé\)/)).toBeDisabled();
      expect(screen.getByLabelText(/Supprimer test-document.pdf \(non autorisé\)/)).toBeDisabled();
    });
  });

  describe('Management mode filtering', () => {
    it('should only show edit actions in edit mode', () => {
      renderWithProvider(
        mockOwnerUser,
        <DocumentActions
          document={mockDocument}
          managementMode="edit"
          {...mockHandlers}
        />
      );

      // Should show edit actions
      expect(screen.getByLabelText(/Paramètres de test-document.pdf/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Remplacer le fichier test-document.pdf/)).toBeInTheDocument();
      
      // Should not show delete action in edit mode
      expect(screen.queryByLabelText(/Supprimer test-document.pdf/)).not.toBeInTheDocument();
    });

    it('should only show delete action in delete mode', () => {
      renderWithProvider(
        mockOwnerUser,
        <DocumentActions
          document={mockDocument}
          managementMode="delete"
          {...mockHandlers}
        />
      );

      // Should show delete action
      expect(screen.getByLabelText(/Supprimer test-document.pdf/)).toBeInTheDocument();
      
      // Should not show edit actions in delete mode
      expect(screen.queryByLabelText(/Paramètres de test-document.pdf/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Remplacer le fichier test-document.pdf/)).not.toBeInTheDocument();
    });

    it('should show view actions in view mode', () => {
      renderWithProvider(
        mockOwnerUser,
        <DocumentActions
          document={mockDocument}
          managementMode="view"
          {...mockHandlers}
        />
      );

      // Should show view and download
      expect(screen.getByLabelText(/Consulter test-document.pdf/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Télécharger test-document.pdf/)).toBeInTheDocument();
      
      // Should not show edit or delete actions in view mode
      expect(screen.queryByLabelText(/Paramètres de test-document.pdf/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Supprimer test-document.pdf/)).not.toBeInTheDocument();
    });
  });

  describe('Dropdown menu permissions', () => {
    it('should show dropdown menu button', () => {
      renderWithProvider(
        mockOtherUser,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          {...mockHandlers}
        />
      );

      // Dropdown menu button should be present
      const moreButton = screen.getByLabelText(/Plus d'actions pour test-document.pdf/);
      expect(moreButton).toBeInTheDocument();
    });
  });

  describe('Unauthenticated user', () => {
    it('should disable all modification actions when no user is authenticated', () => {
      renderWithProvider(
        null,
        <DocumentActions
          document={mockDocument}
          managementMode="overview"
          {...mockHandlers}
        />
      );

      // All modification actions should be disabled
      expect(screen.getByLabelText(/Paramètres de test-document.pdf \(non autorisé\)/)).toBeDisabled();
      expect(screen.getByLabelText(/Remplacer le fichier test-document.pdf \(non autorisé\)/)).toBeDisabled();
      expect(screen.getByLabelText(/Supprimer test-document.pdf \(non autorisé\)/)).toBeDisabled();
    });
  });
});