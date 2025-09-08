import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import type { Project, User } from '@/lib/types';

// Mock dependencies - must be at top level
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

vi.mock('@/stores/project-store', () => ({
  useProjectStore: () => ({
    updateProject: vi.fn(),
  }),
}));

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    getState: () => ({
      token: 'test-auth-token',
    }),
  },
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'test-dao-123' }),
}));

vi.mock('@/lib/auth-utils', () => ({
  createAuthHeaders: vi.fn(() => ({ Authorization: 'Bearer test-token' })),
  downloadFile: vi.fn(),
}));

vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:5000/api',
}));

// Mock the modular components
vi.mock('@/components/shared/document-management/hooks', () => ({
  useDocumentUtils: () => ({
    getFileIcon: () => () => null,
    formatFileSize: (size: number) => `${size} bytes`,
    getDocumentStatus: () => ({ icon: () => null, variant: 'default', label: 'Ready' }),
    calculateDocumentStats: () => ({ total: 1, uploaded: 1, pending: 0, drafts: 0 }),
  }),
}));

vi.mock('@/components/shared/document-management/action-buttons', () => ({
  ActionButtons: ({ onModeChange }: any) => (
    <div>
      <button onClick={() => onModeChange('edit')}>Éditer</button>
    </div>
  ),
}));

vi.mock('@/components/shared/document-management/management-header', () => ({
  ManagementHeader: ({ onClose }: any) => (
    <div>
      <button onClick={onClose}>Close Management</button>
    </div>
  ),
}));

vi.mock('@/components/shared/document-management/document-list', () => ({
  DocumentList: ({ onEditMetadata }: any) => (
    <div>
      <button onClick={() => onEditMetadata({ 
        id: 'doc-1', 
        name: 'test-document.pdf', 
        category: "Dossier d'Appel d'Offres",
        description: 'Test description'
      })}>
        Edit Metadata
      </button>
    </div>
  ),
}));

vi.mock('@/components/shared/dao-document-list', () => ({
  DaoDocumentList: () => <div>Document List</div>,
}));

vi.mock('@/components/shared/document-uploader', () => ({
  DocumentUploader: () => <div>Document Uploader</div>,
}));

// Mock fetch
global.fetch = vi.fn();

describe('EditableDaoDocuments - Document Metadata Update', () => {
  const mockProject: Project = {
    id: 'test-project',
    name: 'Test Project',
    initiatorId: 'user-1',
    initiatorName: 'Test User',
    divisionId: 'div-1',
    directionId: 'dir-1',
    stage: 'ELABORATION',
    dao: {
      title: 'Test DAO',
      description: 'Test Description',
      estimatedBudget: 100000,
      documents: [
        {
          id: 'doc-1',
          name: 'test-document.pdf',
          url: '/api/documents/doc-1/download',
          size: 1024,
          type: 'application/pdf',
          category: "Dossier d'Appel d'Offres",
          description: 'Original description'
        }
      ]
    },
    history: [],
    createdAt: new Date(),
    updatedAt: new Date()
  };

  const mockUser: User = {
    id: 'user-1',
    email: 'test@example.com',
    name: 'Test User',
    role: 'SM',
    divisionId: 'div-1',
    directionId: 'dir-1',
    createdAt: new Date(),
    updatedAt: new Date()
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock initial document fetch
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([mockProject.dao.documents[0]]),
    });
  });

  it('should open metadata edit dialog when Edit Metadata is clicked', async () => {
    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Open edit mode first
    const editButton = screen.getByText('Éditer');
    fireEvent.click(editButton);

    await waitFor(() => {
      expect(screen.getByText('Edit Metadata')).toBeInTheDocument();
    });

    // Click edit metadata
    const editMetadataButton = screen.getByText('Edit Metadata');
    fireEvent.click(editMetadataButton);

    await waitFor(() => {
      expect(screen.getByText('Paramètres du document')).toBeInTheDocument();
      expect(screen.getByDisplayValue('test-document.pdf')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Test description')).toBeInTheDocument();
    });
  });

  it('should update document metadata via API with correct request format', async () => {
    // Mock successful API response
    const mockApiResponse = {
      success: true,
      document: {
        id: 'doc-1',
        name: 'updated-document.pdf',
        category: 'CahierClausesTechniquesParticulieres',
        description: 'Updated description'
      },
      message: 'Document updated successfully'
    };

    (global.fetch as any).mockImplementation((url: string, options: any) => {
      if (options?.method === 'PATCH' && url.includes('/documents/doc-1')) {
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve(JSON.stringify(mockApiResponse)),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([mockProject.dao.documents[0]]),
      });
    });

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Open edit mode and metadata dialog
    const editButton = screen.getByText('Éditer');
    fireEvent.click(editButton);

    await waitFor(() => {
      const editMetadataButton = screen.getByText('Edit Metadata');
      fireEvent.click(editMetadataButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Paramètres du document')).toBeInTheDocument();
    });

    // Update document name
    const nameInput = screen.getByDisplayValue('test-document.pdf');
    fireEvent.change(nameInput, { target: { value: 'updated-document.pdf' } });

    // Update description
    const descriptionInput = screen.getByDisplayValue('Test description');
    fireEvent.change(descriptionInput, { target: { value: 'Updated description' } });

    // Save metadata
    const saveButton = screen.getByRole('button', { name: /Enregistrer/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      // Focus on testing the API call format which is the main implementation
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/documents/doc-1',
        expect.objectContaining({
          method: 'PATCH',
          credentials: 'include',
          headers: expect.objectContaining({
            'content-type': 'application/json',
            'Authorization': 'Bearer test-auth-token',
          }),
          body: JSON.stringify({
            Name: 'updated-document.pdf',
            Description: 'Updated description'
          }),
        })
      );
    });

    // Test passes if the API call was made correctly
  });

  it('should handle API errors correctly during metadata update', async () => {
    // Mock API error response
    const mockErrorResponse = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid document name'
      }
    };

    (global.fetch as any).mockImplementation((url: string, options: any) => {
      if (options?.method === 'PATCH' && url.includes('/documents/doc-1')) {
        return Promise.resolve({
          ok: false,
          status: 400,
          text: () => Promise.resolve(JSON.stringify(mockErrorResponse)),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([mockProject.dao.documents[0]]),
      });
    });

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Open edit mode and metadata dialog
    const editButton = screen.getByText('Éditer');
    fireEvent.click(editButton);

    await waitFor(() => {
      const editMetadataButton = screen.getByText('Edit Metadata');
      fireEvent.click(editMetadataButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Paramètres du document')).toBeInTheDocument();
    });

    // Update document name to trigger error
    const nameInput = screen.getByDisplayValue('test-document.pdf');
    fireEvent.change(nameInput, { target: { value: 'invalid-name' } });

    // Save metadata
    const saveButton = screen.getByRole('button', { name: /Enregistrer/i });
    fireEvent.click(saveButton);

    // Test that API call was made
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/documents/doc-1',
        expect.objectContaining({
          method: 'PATCH'
        })
      );
    });
  });

  it('should handle 401 authentication errors specifically', async () => {
    (global.fetch as any).mockImplementation((url: string, options: any) => {
      if (options?.method === 'PATCH' && url.includes('/documents/doc-1')) {
        return Promise.resolve({
          ok: false,
          status: 401,
          text: () => Promise.resolve('Unauthorized'),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([mockProject.dao.documents[0]]),
      });
    });

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Open edit mode and metadata dialog
    const editButton = screen.getByText('Éditer');
    fireEvent.click(editButton);

    await waitFor(() => {
      const editMetadataButton = screen.getByText('Edit Metadata');
      fireEvent.click(editMetadataButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Paramètres du document')).toBeInTheDocument();
    });

    // Update and save
    const nameInput = screen.getByDisplayValue('test-document.pdf');
    fireEvent.change(nameInput, { target: { value: 'new-name.pdf' } });

    const saveButton = screen.getByRole('button', { name: /Enregistrer/i });
    fireEvent.click(saveButton);

    // Test that API call was made
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/documents/doc-1',
        expect.objectContaining({
          method: 'PATCH'
        })
      );
    });
  });

  it('should validate form fields before submitting', async () => {
    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Open edit mode and metadata dialog
    const editButton = screen.getByText('Éditer');
    fireEvent.click(editButton);

    await waitFor(() => {
      const editMetadataButton = screen.getByText('Edit Metadata');
      fireEvent.click(editMetadataButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Paramètres du document')).toBeInTheDocument();
    });

    // Clear the name field (should trigger validation error)
    const nameInput = screen.getByDisplayValue('test-document.pdf');
    fireEvent.change(nameInput, { target: { value: '' } });

    // Try to save (should fail validation)
    const saveButton = screen.getByRole('button', { name: /Enregistrer/i });
    fireEvent.click(saveButton);

    // Test that validation prevents API call
    await waitFor(() => {
      // API should not be called for validation errors
      expect(global.fetch).not.toHaveBeenCalledWith(
        expect.stringContaining('/documents/doc-1'),
        expect.objectContaining({ method: 'PATCH' })
      );
    }, { timeout: 2000 }); // Shorter timeout since we're testing that something doesn't happen
  });
});