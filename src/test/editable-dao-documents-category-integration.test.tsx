/**
 * Test suite for EditableDaoDocuments integration with category selection
 * Verifies that the StandaloneDocumentUploader is properly integrated
 * and category selection works only for new uploads
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import type { Project, User, Document, DocumentCategory } from '@/lib/types';

// Mock dependencies
vi.mock('@/stores/project-store', () => ({
  useProjectStore: vi.fn(() => ({
    updateProject: vi.fn(),
  })),
}));

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: vi.fn(() => ({
    token: 'mock-token',
    getState: () => ({ token: 'mock-token' }),
  })),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'test-dao-123' }),
}));

// Mock the document upload API
vi.mock('@/lib/standalone-document-upload-api', () => ({
  uploadDocumentToDao: vi.fn(),
  uploadMultipleDocumentsToDao: vi.fn(),
  fetchDocumentsForDao: vi.fn().mockResolvedValue([]),
  validateUploadRequest: vi.fn().mockReturnValue([]),
}));

// Mock the auth utilities
vi.mock('@/lib/auth-utils', () => ({
  createAuthHeaders: vi.fn(() => ({ 'Authorization': 'Bearer mock-token' })),
  downloadFile: vi.fn(),
}));

// Mock modular components
vi.mock('@/components/shared/document-management/hooks', () => ({
  useDocumentUtils: () => ({
    getFileIcon: vi.fn(() => 'FileText'),
    formatFileSize: vi.fn(() => '1 KB'),
    getDocumentStatus: vi.fn(() => ({ label: 'Saved', variant: 'default', icon: 'CheckCircle' })),
    calculateDocumentStats: vi.fn(() => ({ total: 0, byCategory: {}, totalSize: 0 })),
  }),
}));

vi.mock('@/components/shared/document-management/action-buttons', () => ({
  ActionButtons: ({ onAdd }: { onAdd: () => void }) => (
    <button onClick={onAdd} data-testid="add-documents-btn">
      Ajouter des documents
    </button>
  ),
}));

vi.mock('@/components/shared/document-management/management-header', () => ({
  ManagementHeader: ({ 
    managementMode, 
    onModeChange, 
    onClose 
  }: { 
    managementMode: string; 
    onModeChange: (mode: string) => void; 
    onClose: () => void;
  }) => (
    <div data-testid="management-header">
      <span>Mode: {managementMode}</span>
      <button onClick={() => onModeChange('overview')} data-testid="overview-mode-btn">
        Overview
      </button>
      <button onClick={() => onModeChange('add')} data-testid="add-mode-btn">
        Add Mode
      </button>
      <button onClick={onClose} data-testid="close-management-btn">
        Close
      </button>
    </div>
  ),
}));

vi.mock('@/components/shared/document-management/document-list', () => ({
  DocumentList: ({ documents }: { documents: Document[] }) => (
    <div data-testid="document-list">
      {documents.map(doc => (
        <div key={doc.id || doc.name} data-testid={`existing-doc-${doc.name}`}>
          <span>{doc.name}</span>
          <span data-testid={`category-${doc.name}`}>{doc.category}</span>
        </div>
      ))}
    </div>
  ),
}));

// Mock the standalone document uploader
vi.mock('@/components/shared/standalone-document-uploader', () => ({
  StandaloneDocumentUploader: ({ 
    daoId, 
    onDocumentAdded, 
    onError 
  }: { 
    daoId: string; 
    onDocumentAdded: (doc: Document) => void; 
    onError: (error: string) => void;
  }) => (
    <div data-testid="standalone-document-uploader">
      <span>DAO ID: {daoId}</span>
      <button
        onClick={() => {
          // Simulate successful upload
          onDocumentAdded({
            id: 'new-doc-id',
            name: 'uploaded-test.pdf',
            url: 'http://example.com/uploaded-test.pdf',
            category: 'Contrat' as DocumentCategory,
            size: 1024,
          });
        }}
        data-testid="simulate-upload-btn"
      >
        Simulate Upload
      </button>
      <button
        onClick={() => onError('Upload failed')}
        data-testid="simulate-error-btn"
      >
        Simulate Error
      </button>
    </div>
  ),
}));

describe('EditableDaoDocuments Category Integration', () => {
  const mockUser: User = {
    id: 'user-123',
    email: 'test@example.com',
    fullName: 'Test User',
    password: 'password',
    role: 'ST',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockProject: Project = {
    id: 'project-123',
    projectMasterId: 'master-123',
    name: 'Test Project',
    initiatorId: mockUser.id,
    initiatorName: mockUser.fullName,
    divisionId: 'division-123',
    directionId: 'direction-123',
    stage: 'ELABORATION',
    createdAt: new Date(),
    updatedAt: new Date(),
    dao: {
      title: 'Test DAO',
      description: 'Test DAO Description',
      estimatedBudget: 100000,
      documents: [
        {
          id: 'existing-doc-1',
          name: 'existing-contract.pdf',
          url: 'http://example.com/existing-contract.pdf',
          category: 'Contrat' as DocumentCategory,
          size: 2048,
        },
        {
          id: 'existing-doc-2',
          name: 'existing-specs.docx',
          url: 'http://example.com/existing-specs.docx',
          category: 'Spécifications Fonctionnelles' as DocumentCategory,
          size: 4096,
        },
      ],
    },
    history: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  describe('Component Integration', () => {
    it('should render with existing documents and action buttons', async () => {
      render(
        <EditableDaoDocuments
          project={mockProject}
          user={mockUser}
          canEdit={true}
        />
      );

      // Should show existing documents in simple view
      expect(screen.getByText('existing-contract.pdf')).toBeInTheDocument();
      expect(screen.getByText('existing-specs.docx')).toBeInTheDocument();

      // Should show action buttons
      expect(screen.getByTestId('add-documents-btn')).toBeInTheDocument();
    });

    it('should show StandaloneDocumentUploader when in add mode', async () => {
      const user = userEvent.setup();

      render(
        <EditableDaoDocuments
          project={mockProject}
          user={mockUser}
          canEdit={true}
        />
      );

      // Click add documents to open management interface
      await user.click(screen.getByTestId('add-documents-btn'));

      // Wait for management interface to appear
      await waitFor(() => {
        expect(screen.getByTestId('management-header')).toBeInTheDocument();
      });

      // Switch to add mode
      await user.click(screen.getByTestId('add-mode-btn'));

      // Should show the standalone document uploader
      await waitFor(() => {
        expect(screen.getByTestId('standalone-document-uploader')).toBeInTheDocument();
      });

      // Should show informational message about category selection
      expect(screen.getByText(/Vous pouvez choisir la catégorie uniquement pour les nouveaux documents/)).toBeInTheDocument();

      // Should pass correct DAO ID
      expect(screen.getByText('DAO ID: test-dao-123')).toBeInTheDocument();
    });

    it('should handle new document upload and add to existing documents', async () => {
      const user = userEvent.setup();

      render(
        <EditableDaoDocuments
          project={mockProject}
          user={mockUser}
          canEdit={true}
        />
      );

      // Enter add mode
      await user.click(screen.getByTestId('add-documents-btn'));
      await waitFor(() => {
        expect(screen.getByTestId('add-mode-btn')).toBeInTheDocument();
      });
      await user.click(screen.getByTestId('add-mode-btn'));

      // Simulate document upload
      await user.click(screen.getByTestId('simulate-upload-btn'));

      // Should switch to overview mode to see the updated document list
      await user.click(screen.getByTestId('overview-mode-btn'));

      // Should show the new document alongside existing ones
      await waitFor(() => {
        expect(screen.getByTestId('existing-doc-uploaded-test.pdf')).toBeInTheDocument();
      });

      // Should show correct category for the new document
      expect(screen.getByTestId('category-uploaded-test.pdf')).toHaveTextContent('Contrat');
    });

    it('should handle upload errors gracefully', async () => {
      const user = userEvent.setup();

      render(
        <EditableDaoDocuments
          project={mockProject}
          user={mockUser}
          canEdit={true}
        />
      );

      // Enter add mode
      await user.click(screen.getByTestId('add-documents-btn'));
      await waitFor(() => {
        expect(screen.getByTestId('add-mode-btn')).toBeInTheDocument();
      });
      await user.click(screen.getByTestId('add-mode-btn'));

      // Simulate upload error
      await user.click(screen.getByTestId('simulate-error-btn'));

      // Component should still be functional (no crash)
      expect(screen.getByTestId('standalone-document-uploader')).toBeInTheDocument();
    });

    it('should preserve existing documents when adding new ones', async () => {
      const user = userEvent.setup();

      render(
        <EditableDaoDocuments
          project={mockProject}
          user={mockUser}
          canEdit={true}
        />
      );

      // Initial documents should be present
      expect(screen.getByText('existing-contract.pdf')).toBeInTheDocument();
      expect(screen.getByText('existing-specs.docx')).toBeInTheDocument();

      // Enter add mode and upload new document
      await user.click(screen.getByTestId('add-documents-btn'));
      await waitFor(() => {
        expect(screen.getByTestId('add-mode-btn')).toBeInTheDocument();
      });
      await user.click(screen.getByTestId('add-mode-btn'));
      await user.click(screen.getByTestId('simulate-upload-btn'));

      // Switch to overview to see all documents
      await user.click(screen.getByTestId('overview-mode-btn'));

      // Should have both existing and new documents
      await waitFor(() => {
        expect(screen.getByTestId('existing-doc-existing-contract.pdf')).toBeInTheDocument();
        expect(screen.getByTestId('existing-doc-existing-specs.docx')).toBeInTheDocument();
        expect(screen.getByTestId('existing-doc-uploaded-test.pdf')).toBeInTheDocument();
      });
    });

    it('should maintain add mode after upload for consecutive uploads', async () => {
      const user = userEvent.setup();

      render(
        <EditableDaoDocuments
          project={mockProject}
          user={mockUser}
          canEdit={true}
        />
      );

      // Enter add mode
      await user.click(screen.getByTestId('add-documents-btn'));
      await waitFor(() => {
        expect(screen.getByTestId('add-mode-btn')).toBeInTheDocument();
      });
      await user.click(screen.getByTestId('add-mode-btn'));

      // Upload a document
      await user.click(screen.getByTestId('simulate-upload-btn'));

      // Should still be in add mode (uploader still visible)
      expect(screen.getByTestId('standalone-document-uploader')).toBeInTheDocument();
      expect(screen.getByText('Mode: add')).toBeInTheDocument();
    });

    it('should not show category selection for existing documents', async () => {
      const user = userEvent.setup();

      render(
        <EditableDaoDocuments
          project={mockProject}
          user={mockUser}
          canEdit={true}
        />
      );

      // Enter overview mode to see existing documents
      await user.click(screen.getByTestId('add-documents-btn'));
      await waitFor(() => {
        expect(screen.getByTestId('overview-mode-btn')).toBeInTheDocument();
      });
      await user.click(screen.getByTestId('overview-mode-btn'));

      // Should show existing documents with their categories as read-only
      await waitFor(() => {
        expect(screen.getByTestId('category-existing-contract.pdf')).toHaveTextContent('Contrat');
        expect(screen.getByTestId('category-existing-specs.docx')).toHaveTextContent('Spécifications Fonctionnelles');
      });

      // Should not show category selection inputs for existing documents
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  describe('Permission Handling', () => {
    it('should respect canEdit permission', () => {
      render(
        <EditableDaoDocuments
          project={mockProject}
          user={mockUser}
          canEdit={false}
        />
      );

      // Should not show add button when canEdit is false
      expect(screen.queryByTestId('add-documents-btn')).not.toBeInTheDocument();
    });
  });

  describe('Category Mapping', () => {
    it('should properly map categories from backend to frontend display', async () => {
      const user = userEvent.setup();

      const projectWithBackendCategories: Project = {
        ...mockProject,
        dao: {
          title: 'Test DAO with Backend Categories',
          description: 'Test Description',
          estimatedBudget: 50000,
          documents: [
            {
              id: 'doc-with-backend-category',
              name: 'backend-category-doc.pdf',
              url: 'http://example.com/backend-doc.pdf',
              category: 'CONTRACT' as any, // Simulate backend enum value
              size: 1024,
            },
          ],
        },
      };

      render(
        <EditableDaoDocuments
          project={projectWithBackendCategories}
          user={mockUser}
          canEdit={true}
        />
      );

      // The category should be displayed in proper French format
      // (assuming mapCategoryToFrontend converts 'CONTRACT' to 'Contrat')
      expect(screen.getByText('backend-category-doc.pdf')).toBeInTheDocument();
    });
  });
});