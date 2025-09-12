/**
 * Test suite for bulk operations with ownership validation
 * 
 * Tests the bulk operations functionality including ownership validation,
 * admin override capabilities, and proper UI feedback.
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BulkOperations } from '@/components/shared/document-management/bulk-operations';
import { BulkSelectionToolbar } from '@/components/shared/document-management/bulk-selection-toolbar';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { useBulkDocumentSelection } from '@/hooks/use-bulk-document-selection';
import { useAuthStore } from '@/stores/auth-store';
import type { Document, User } from '@/lib/types';

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: vi.fn()
}));

// Mock the document operations
vi.mock('@/lib/api-middleware/document-operations', () => ({
  useDocumentOperations: () => ({
    bulkDeleteDocuments: vi.fn().mockResolvedValue({
      successful: ['doc-1', 'doc-2'],
      failed: []
    })
  })
}));

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn()
  })
}));

describe('Bulk Operations with Ownership Validation', () => {
  const mockCurrentUser: User = {
    id: 'user-1',
    name: 'Current User',
    email: 'current@example.com',
    role: 'ST'
  };

  const mockAdminUser: User = {
    id: 'admin-1',
    name: 'Admin User',
    email: 'admin@example.com',
    role: 'Admin'
  };

  const mockDocuments: Document[] = [
    {
      id: 'doc-1',
      name: 'My Document 1.pdf',
      url: '#',
      uploadedBy: 'user-1',
      uploadedByUser: {
        id: 'user-1',
        name: 'Current User',
        email: 'current@example.com'
      }
    },
    {
      id: 'doc-2',
      name: 'My Document 2.pdf',
      url: '#',
      uploadedBy: 'user-1',
      uploadedByUser: {
        id: 'user-1',
        name: 'Current User',
        email: 'current@example.com'
      }
    },
    {
      id: 'doc-3',
      name: 'Other User Document.pdf',
      url: '#',
      uploadedBy: 'user-2',
      uploadedByUser: {
        id: 'user-2',
        name: 'Other User',
        email: 'other@example.com'
      }
    },
    {
      id: 'doc-4',
      name: 'Orphaned Document.pdf',
      url: '#',
      uploadedBy: undefined,
      uploadedByUser: undefined
    }
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderWithProvider = (component: React.ReactElement, user: User = mockCurrentUser) => {
    (useAuthStore as any).mockReturnValue({ user });
    
    return render(
      <DocumentOwnershipProvider>
        {component}
      </DocumentOwnershipProvider>
    );
  };

  describe('BulkOperations Component', () => {
    it('should show correct selectable and restricted document counts for regular user', () => {
      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />
      );

      // Should show 2 selectable documents (owned by current user)
      expect(screen.getByText((content, element) => {
        return element?.textContent?.includes('2') && element?.textContent?.includes('document(s) modifiable(s)');
      })).toBeInTheDocument();
      
      // Should show 2 restricted documents (not owned by current user)
      expect(screen.getByText((content, element) => {
        return element?.textContent?.includes('2') && element?.textContent?.includes('document(s) restreint(s)');
      })).toBeInTheDocument();
    });

    it('should show all documents as selectable for admin user', () => {
      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />,
        mockAdminUser
      );

      // Admin should be able to select all documents
      expect(screen.getByText((content, element) => {
        return element?.textContent?.includes('4') && element?.textContent?.includes('document(s) modifiable(s)');
      })).toBeInTheDocument();
      
      // No restricted documents for admin
      expect(screen.queryByText(/restreint\(s\)/)).not.toBeInTheDocument();
    });

    it('should allow selection of only owned documents for regular user', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />
      );

      // Try to select owned document - should work
      const ownedDocCheckbox = screen.getByLabelText(/Sélectionner My Document 1/);
      await user.click(ownedDocCheckbox);
      expect(ownedDocCheckbox).toBeChecked();

      // Try to select other user's document - checkbox should be disabled
      const otherDocCheckbox = screen.getByLabelText(/Sélectionner Other User Document/);
      expect(otherDocCheckbox).toBeDisabled();
    });

    it('should show admin override warning when admin selects others documents', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />,
        mockAdminUser
      );

      // Select a document not owned by admin
      const otherDocCheckbox = screen.getByLabelText(/Sélectionner Other User Document/);
      await user.click(otherDocCheckbox);

      // Should show admin override warning
      expect(screen.getByText(/action\(s\) admin/)).toBeInTheDocument();
      expect(screen.getByText(/En tant qu'administrateur.*autres utilisateurs/)).toBeInTheDocument();
    });

    it('should show restriction warning for regular user', () => {
      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />
      );

      // Should show restriction warning
      expect(screen.getByText(/ne peuvent pas être sélectionnés.*propriétaire/)).toBeInTheDocument();
    });

    it('should enable bulk delete button only when operable documents are selected', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />
      );

      // Initially no delete button should be visible
      expect(screen.queryByRole('button', { name: /Supprimer/ })).not.toBeInTheDocument();

      // Select an owned document
      const ownedDocCheckbox = screen.getByLabelText(/Sélectionner My Document 1/);
      await user.click(ownedDocCheckbox);

      // Delete button should appear
      expect(screen.getByRole('button', { name: /Supprimer \(1\)/ })).toBeInTheDocument();
    });

    it('should show select all functionality correctly', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />
      );

      const selectAllCheckbox = screen.getByLabelText(/Sélectionner tout/);
      
      // Click select all
      await user.click(selectAllCheckbox);

      // Should select only the selectable documents (2 owned by current user)
      expect(screen.getByText(/2 sélectionné\(s\)/)).toBeInTheDocument();
      
      // Delete button should show count of 2
      expect(screen.getByRole('button', { name: /Supprimer \(2\)/ })).toBeInTheDocument();
    });
  });

  describe('BulkSelectionToolbar Component', () => {
    it('should not render if no documents are selectable', () => {
      const restrictedDocuments = mockDocuments.filter(doc => doc.uploadedBy !== 'user-1');
      
      const { container } = renderWithProvider(
        <BulkSelectionToolbar 
          documents={restrictedDocuments} 
          projectId="project-1" 
        />
      );

      expect(container.firstChild).toBeNull();
    });

    it('should show correct selection statistics', () => {
      renderWithProvider(
        <BulkSelectionToolbar 
          documents={mockDocuments} 
          projectId="project-1" 
        />
      );

      expect(screen.getByText(/2 modifiable\(s\)/)).toBeInTheDocument();
      expect(screen.getByText(/2 restreint\(s\)/)).toBeInTheDocument();
    });

    it('should show edit action when enabled', () => {
      renderWithProvider(
        <BulkSelectionToolbar 
          documents={mockDocuments} 
          projectId="project-1" 
          showEditAction={true}
        />
      );

      // Select all to enable actions
      const selectAllCheckbox = screen.getByLabelText(/Tout sélectionner/);
      fireEvent.click(selectAllCheckbox);

      expect(screen.getByRole('button', { name: /Modifier/ })).toBeInTheDocument();
    });
  });

  describe('useBulkDocumentSelection Hook', () => {
    const TestComponent = ({ documents }: { documents: Document[] }) => {
      const {
        state,
        actions,
        stats,
        getOperableDocuments,
        validateBulkOperation
      } = useBulkDocumentSelection(documents);

      const deleteValidation = validateBulkOperation('delete');

      return (
        <div>
          <div data-testid="stats">
            {JSON.stringify({
              totalDocuments: stats.totalDocuments,
              selectableCount: stats.selectableCount,
              restrictedCount: stats.restrictedCount,
              selectedCount: stats.selectedCount
            })}
          </div>
          <div data-testid="validation">
            {JSON.stringify({
              canProceed: deleteValidation.canProceed,
              warningsCount: deleteValidation.warnings.length,
              errorsCount: deleteValidation.errors.length
            })}
          </div>
          <button 
            onClick={() => actions.selectDocument('doc-1')}
            data-testid="select-doc-1"
          >
            Select Doc 1
          </button>
          <button 
            onClick={() => actions.selectAll()}
            data-testid="select-all"
          >
            Select All
          </button>
          <div data-testid="operable-count">
            {getOperableDocuments().length}
          </div>
        </div>
      );
    };

    it('should calculate correct statistics for regular user', () => {
      renderWithProvider(<TestComponent documents={mockDocuments} />);

      const stats = JSON.parse(screen.getByTestId('stats').textContent!);
      expect(stats).toEqual({
        totalDocuments: 4,
        selectableCount: 2, // Only owned documents
        restrictedCount: 2, // Other user's + orphaned documents
        selectedCount: 0
      });
    });

    it('should validate bulk operations correctly', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(<TestComponent documents={mockDocuments} />);

      // Initially should not be able to proceed (no selection)
      let validation = JSON.parse(screen.getByTestId('validation').textContent!);
      expect(validation.canProceed).toBe(false);
      expect(validation.errorsCount).toBe(1);

      // Select a document
      await user.click(screen.getByTestId('select-doc-1'));

      // Should now be able to proceed
      validation = JSON.parse(screen.getByTestId('validation').textContent!);
      expect(validation.canProceed).toBe(true);
      expect(validation.errorsCount).toBe(0);
    });

    it('should handle select all correctly', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(<TestComponent documents={mockDocuments} />);

      await user.click(screen.getByTestId('select-all'));

      // Should select only selectable documents
      const stats = JSON.parse(screen.getByTestId('stats').textContent!);
      expect(stats.selectedCount).toBe(2);

      // Should have 2 operable documents
      expect(screen.getByTestId('operable-count').textContent).toBe('2');
    });
  });

  describe('Admin Override Scenarios', () => {
    it('should show admin override confirmation in delete dialog', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />,
        mockAdminUser
      );

      // Select a document not owned by admin
      const otherDocCheckbox = screen.getByLabelText(/Sélectionner Other User Document/);
      await user.click(otherDocCheckbox);

      // Click delete button
      const deleteButton = screen.getByRole('button', { name: /Supprimer/ });
      await user.click(deleteButton);

      // Should show admin override warning in dialog
      expect(screen.getByText(/Action administrateur/)).toBeInTheDocument();
      expect(screen.getByText((content, element) => {
        return element?.textContent?.includes('appartiennent à d\'autres utilisateurs');
      })).toBeInTheDocument();
    });

    it('should track admin override documents correctly', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />,
        mockAdminUser
      );

      // Select mix of owned and other documents
      await user.click(screen.getByLabelText(/Sélectionner My Document 1/)); // Not owned by admin
      await user.click(screen.getByLabelText(/Sélectionner Other User Document/)); // Not owned by admin

      // Should show admin override count
      expect(screen.getByText((content, element) => {
        return element?.textContent?.includes('2') && element?.textContent?.includes('action(s) admin');
      })).toBeInTheDocument();
    });
  });

  describe('Error Handling', () => {
    it('should handle bulk operation failures gracefully', async () => {
      const user = userEvent.setup();
      
      // Mock failed bulk delete
      const mockBulkDelete = vi.fn().mockResolvedValue({
        successful: ['doc-1'],
        failed: [{ documentId: 'doc-2', error: new Error('Permission denied') }]
      });
      
      vi.doMock('@/lib/api-middleware/document-operations', () => ({
        useDocumentOperations: () => ({
          bulkDeleteDocuments: mockBulkDelete
        })
      }));

      renderWithProvider(
        <BulkOperations 
          documents={mockDocuments} 
          projectId="project-1" 
        />
      );

      // Select documents and delete
      await user.click(screen.getByLabelText(/Sélectionner My Document 1/));
      await user.click(screen.getByLabelText(/Sélectionner My Document 2/));
      await user.click(screen.getByRole('button', { name: /Supprimer/ }));
      await user.click(screen.getByRole('button', { name: /Supprimer/ })); // Confirm

      // Should show operation result
      await waitFor(() => {
        expect(screen.getByText((content, element) => {
          return element?.textContent?.includes('1 document(s) supprimé(s) avec succès');
        })).toBeInTheDocument();
        expect(screen.getByText((content, element) => {
          return element?.textContent?.includes('1 document(s) n\'ont pas pu être supprimés');
        })).toBeInTheDocument();
      });
    });
  });
});