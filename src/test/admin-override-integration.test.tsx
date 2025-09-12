import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DocumentActions } from '@/components/shared/document-management/document-actions';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { useAuthStore } from '@/stores/auth-store';
import type { Document, User } from '@/lib/types';

// Mock the auth store
vi.mock('@/stores/auth-store');
const mockUseAuthStore = vi.mocked(useAuthStore);

describe('Admin Override Integration Tests', () => {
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
    },
    url: 'https://example.com/doc.pdf',
    size: 1024000,
    type: 'application/pdf'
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
    mockUseAuthStore.mockReturnValue({
      user: mockAdminUser,
      isAuthenticated: true,
      login: vi.fn(),
      logout: vi.fn(),
      updateUser: vi.fn(),
    });
  });

  const renderWithProvider = (user: User | null, component: React.ReactElement) => {
    mockUseAuthStore.mockReturnValue({
      user,
      isAuthenticated: !!user,
      login: vi.fn(),
      logout: vi.fn(),
      updateUser: vi.fn(),
    });

    return render(
      <DocumentOwnershipProvider>
        {component}
      </DocumentOwnershipProvider>
    );
  };

  it('should show admin indicators for all admin override actions', () => {
    renderWithProvider(
      mockAdminUser,
      <DocumentActions
        document={mockDocument}
        managementMode="overview"
        showAdminWarnings={true}
        {...mockHandlers}
      />
    );

    // Should show admin indicators for admin override actions
    const adminIndicators = screen.queryAllByTestId('admin-indicator');
    expect(adminIndicators.length).toBeGreaterThan(0);
  });

  it('should complete full admin override workflow for edit action', async () => {
    renderWithProvider(
      mockAdminUser,
      <DocumentActions
        document={mockDocument}
        managementMode="overview"
        showAdminWarnings={true}
        {...mockHandlers}
      />
    );

    // Click edit button to trigger admin override
    const editButton = screen.getByLabelText(/Paramètres de test-document.pdf/);
    fireEvent.click(editButton);

    // Verify admin override dialog appears
    await waitFor(() => {
      expect(screen.getByText('Action d\'Administrateur')).toBeInTheDocument();
    });

    // Verify dialog content
    expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
    expect(screen.getByText('John Doe (john@example.com)')).toBeInTheDocument();
    expect(screen.getByText(/Modifier les paramètres du document/)).toBeInTheDocument();

    // Confirm the action
    const confirmButton = screen.getByRole('button', { name: /Confirmer l'Action/ });
    fireEvent.click(confirmButton);

    // Verify action was executed
    expect(mockHandlers.onEditMetadata).toHaveBeenCalledWith(mockDocument);
  });

  it('should complete full admin override workflow for delete action with destructive styling', async () => {
    renderWithProvider(
      mockAdminUser,
      <DocumentActions
        document={mockDocument}
        managementMode="overview"
        showAdminWarnings={true}
        {...mockHandlers}
      />
    );

    // Click delete button to trigger admin override
    const deleteButton = screen.getByLabelText(/Supprimer test-document.pdf/);
    fireEvent.click(deleteButton);

    // Verify admin override dialog appears
    await waitFor(() => {
      expect(screen.getByText('Action d\'Administrateur')).toBeInTheDocument();
    });

    // Verify destructive styling on confirm button
    const confirmButton = screen.getByRole('button', { name: /Confirmer l'Action/ });
    expect(confirmButton).toHaveClass('bg-red-600');

    // Confirm the action
    fireEvent.click(confirmButton);

    // Verify action was executed
    expect(mockHandlers.onDelete).toHaveBeenCalledWith(mockDocument);
  });

  it('should cancel admin override workflow when user clicks cancel', async () => {
    renderWithProvider(
      mockAdminUser,
      <DocumentActions
        document={mockDocument}
        managementMode="overview"
        showAdminWarnings={true}
        {...mockHandlers}
      />
    );

    // Click edit button to trigger admin override
    const editButton = screen.getByLabelText(/Paramètres de test-document.pdf/);
    fireEvent.click(editButton);

    // Verify admin override dialog appears
    await waitFor(() => {
      expect(screen.getByText('Action d\'Administrateur')).toBeInTheDocument();
    });

    // Cancel the action
    const cancelButton = screen.getByRole('button', { name: /Annuler/ });
    fireEvent.click(cancelButton);

    // Verify action was not executed
    expect(mockHandlers.onEditMetadata).not.toHaveBeenCalled();

    // Verify dialog is closed
    await waitFor(() => {
      expect(screen.queryByText('Action d\'Administrateur')).not.toBeInTheDocument();
    });
  });

  it('should show dropdown menu button for overview mode', () => {
    renderWithProvider(
      mockAdminUser,
      <DocumentActions
        document={mockDocument}
        managementMode="overview"
        showAdminWarnings={true}
        {...mockHandlers}
      />
    );

    // Should show the dropdown menu button
    const moreButton = screen.getByLabelText(/Plus d'actions pour test-document.pdf/);
    expect(moreButton).toBeInTheDocument();
    
    // The dropdown functionality is tested in other test files
    // This test focuses on the admin override system integration
  });

  it('should not show admin override dialog when showAdminWarnings is false', () => {
    renderWithProvider(
      mockAdminUser,
      <DocumentActions
        document={mockDocument}
        managementMode="overview"
        showAdminWarnings={false}
        {...mockHandlers}
      />
    );

    // Click edit button
    const editButton = screen.getByLabelText(/Paramètres de test-document.pdf/);
    fireEvent.click(editButton);

    // Should execute action directly without dialog
    expect(mockHandlers.onEditMetadata).toHaveBeenCalledWith(mockDocument);
    expect(screen.queryByText('Action d\'Administrateur')).not.toBeInTheDocument();
  });

  it('should handle document with no owner information', async () => {
    const documentWithoutOwner: Document = {
      ...mockDocument,
      uploadedBy: undefined,
      uploadedByUser: undefined
    };

    renderWithProvider(
      mockAdminUser,
      <DocumentActions
        document={documentWithoutOwner}
        managementMode="overview"
        showAdminWarnings={true}
        {...mockHandlers}
      />
    );

    // Click edit button to trigger admin override
    const editButton = screen.getByLabelText(/Paramètres de test-document.pdf/);
    fireEvent.click(editButton);

    // Verify admin override dialog appears
    await waitFor(() => {
      expect(screen.getByText('Action d\'Administrateur')).toBeInTheDocument();
    });

    // Verify unknown user is displayed
    expect(screen.getByText('Utilisateur inconnu')).toBeInTheDocument();

    // Confirm the action
    const confirmButton = screen.getByRole('button', { name: /Confirmer l'Action/ });
    fireEvent.click(confirmButton);

    // Verify action was executed
    expect(mockHandlers.onEditMetadata).toHaveBeenCalledWith(documentWithoutOwner);
  });

  it('should show admin indicators in dropdown menu items', () => {
    renderWithProvider(
      mockAdminUser,
      <DocumentActions
        document={mockDocument}
        managementMode="overview"
        showAdminWarnings={true}
        {...mockHandlers}
      />
    );

    // Open dropdown menu
    const moreButton = screen.getByLabelText(/Plus d'actions pour test-document.pdf/);
    fireEvent.click(moreButton);

    // Should show admin indicators in dropdown items
    const adminIndicators = screen.queryAllByTestId('admin-indicator');
    expect(adminIndicators.length).toBeGreaterThan(0);
  });
});