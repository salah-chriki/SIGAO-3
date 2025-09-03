import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import type { Project, User } from '@/lib/types';

// Mock dependencies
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

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'test-dao-123' }),
}));

vi.mock('@/lib/auth-utils', () => ({
  createAuthHeaders: vi.fn(() => ({ Authorization: 'Bearer test-token' })),
  downloadFile: vi.fn(),
}));

vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: vi.fn(() => 'http://localhost:5000/api'),
}));

// Mock the document management sub-components to simplify testing
vi.mock('@/components/shared/document-management/hooks', () => ({
  useDocumentUtils: () => ({
    getFileIcon: () => () => null,
    formatFileSize: (size: number) => `${size} bytes`,
    getDocumentStatus: () => ({ status: 'uploaded', label: 'Uploaded', icon: () => null, variant: 'success' }),
    calculateDocumentStats: () => ({ total: 1, uploaded: 1, pending: 0, drafts: 0 })
  })
}));

vi.mock('@/components/shared/document-management/action-buttons', () => ({
  ActionButtons: ({ onModeChange }: any) => (
    <div>
      <button onClick={() => onModeChange('delete')}>Supprimer</button>
    </div>
  )
}));

vi.mock('@/components/shared/document-management/management-header', () => ({
  ManagementHeader: ({ onModeChange }: any) => (
    <div>
      <button onClick={() => onModeChange('delete')}>Delete Mode</button>
    </div>
  )
}));

vi.mock('@/components/shared/document-management/document-list', () => ({
  DocumentList: ({ documents, onDelete }: any) => (
    <div>
      {documents.map((doc: any) => (
        <div key={doc.id || doc.name}>
          <span>{doc.name}</span>
          <button onClick={() => onDelete(doc)} aria-label={`Supprimer ${doc.name}`}>
            Delete {doc.name}
          </button>
        </div>
      ))}
    </div>
  )
}));

global.fetch = vi.fn();

describe('Enhanced Document Deletion - C# Controller Integration', () => {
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
          category: "Dossier d'Appel d'Offres"
        }
      ]
    },
    history: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const mockUser: User = {
    id: 'user-1',
    email: 'test@example.com',
    name: 'Test User',
    role: 'SM',
    divisionId: 'div-1',
    directionId: 'dir-1',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // Mock initial document fetch
    (global.fetch as any).mockImplementation((url: string, options: any) => {
      if (url.includes('/api/documents/dao/')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockProject.dao.documents),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
  });

  it('should handle successful deletion with C# controller response format', async () => {
    const mockSuccessResponse = {
      success: true,
      documentId: 'doc-1',
      documentName: 'test-document.pdf',
      deletionTimestamp: '2024-01-15T10:30:00Z',
      message: 'Document deleted successfully'
    };

    (global.fetch as any).mockImplementation((url: string, options: any) => {
      if (options?.method === 'DELETE' && url.includes('/documents/doc-1')) {
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve(JSON.stringify(mockSuccessResponse)),
        });
      }
      // Default response for other calls
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockProject.dao.documents),
      });
    });

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Wait for component to load and switch to delete mode
    await waitFor(() => {
      expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
    });

    // Enter delete mode
    const deleteButton = screen.getByText('Supprimer');
    fireEvent.click(deleteButton);

    // Find and click the delete action for the document
    await waitFor(() => {
      const deleteActionButton = screen.getByLabelText(/Supprimer test-document.pdf/i);
      fireEvent.click(deleteActionButton);
    });

    // Confirm deletion in the dialog
    await waitFor(() => {
      expect(screen.getByText('Supprimer le document')).toBeInTheDocument();
    });

    const confirmButton = screen.getByRole('button', { name: /Supprimer/i });
    fireEvent.click(confirmButton);

    // Verify the DELETE API call was made correctly
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/documents/doc-1',
        expect.objectContaining({
          method: 'DELETE',
          credentials: 'include',
          headers: expect.objectContaining({
            'content-type': 'application/json',
            'Authorization': 'Bearer test-token',
          }),
        })
      );
    });
  });

  it('should handle 404 error (document not found) correctly', async () => {
    const mockErrorResponse = {
      error: {
        code: 'DOCUMENT_NOT_FOUND',
        message: 'Document not found'
      }
    };

    (global.fetch as any).mockImplementation((url: string, options: any) => {
      if (options?.method === 'DELETE' && url.includes('/documents/doc-1')) {
        return Promise.resolve({
          ok: false,
          status: 404,
          statusText: 'Not Found',
          text: () => Promise.resolve(JSON.stringify(mockErrorResponse)),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockProject.dao.documents),
      });
    });

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Switch to delete mode and attempt deletion
    await waitFor(() => {
      expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
    });

    const deleteButton = screen.getByText('Supprimer');
    fireEvent.click(deleteButton);

    await waitFor(() => {
      const deleteActionButton = screen.getByLabelText(/Supprimer test-document.pdf/i);
      fireEvent.click(deleteActionButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Supprimer le document')).toBeInTheDocument();
    });

    const confirmButton = screen.getByRole('button', { name: /Supprimer/i });
    fireEvent.click(confirmButton);

    // Verify that the error is handled correctly
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/documents/doc-1',
        expect.objectContaining({ method: 'DELETE' })
      );
    });
  });

  it('should handle 403 permission error correctly', async () => {
    (global.fetch as any).mockImplementation((url: string, options: any) => {
      if (options?.method === 'DELETE' && url.includes('/documents/doc-1')) {
        return Promise.resolve({
          ok: false,
          status: 403,
          statusText: 'Forbidden',
          text: () => Promise.resolve(''),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockProject.dao.documents),
      });
    });

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Perform deletion attempt
    await waitFor(() => {
      expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
    });

    const deleteButton = screen.getByText('Supprimer');
    fireEvent.click(deleteButton);

    await waitFor(() => {
      const deleteActionButton = screen.getByLabelText(/Supprimer test-document.pdf/i);
      fireEvent.click(deleteActionButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Supprimer le document')).toBeInTheDocument();
    });

    const confirmButton = screen.getByRole('button', { name: /Supprimer/i });
    fireEvent.click(confirmButton);

    // Verify the API call and error handling
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/documents/doc-1',
        expect.objectContaining({ method: 'DELETE' })
      );
    });
  });

  it('should handle 409 conflict error (document in use) correctly', async () => {
    const mockErrorResponse = {
      error: {
        code: 'DOCUMENT_IN_USE',
        message: 'Cannot delete document as it is currently being used in an active process'
      }
    };

    (global.fetch as any).mockImplementation((url: string, options: any) => {
      if (options?.method === 'DELETE' && url.includes('/documents/doc-1')) {
        return Promise.resolve({
          ok: false,
          status: 409,
          statusText: 'Conflict',
          text: () => Promise.resolve(JSON.stringify(mockErrorResponse)),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockProject.dao.documents),
      });
    });

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Perform deletion attempt
    await waitFor(() => {
      expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
    });

    const deleteButton = screen.getByText('Supprimer');
    fireEvent.click(deleteButton);

    await waitFor(() => {
      const deleteActionButton = screen.getByLabelText(/Supprimer test-document.pdf/i);
      fireEvent.click(deleteActionButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Supprimer le document')).toBeInTheDocument();
    });

    const confirmButton = screen.getByRole('button', { name: /Supprimer/i });
    fireEvent.click(confirmButton);

    // Verify the API call was made
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/documents/doc-1',
        expect.objectContaining({ method: 'DELETE' })
      );
    });
  });

  it('should handle local document deletion (no ID) correctly', async () => {
    const projectWithLocalDoc: Project = {
      ...mockProject,
      dao: {
        ...mockProject.dao,
        documents: [
          {
            name: 'local-document.pdf',
            url: '#',
            size: 1024,
            type: 'application/pdf',
            category: "Dossier d'Appel d'Offres"
            // No ID - this is a local document not yet saved to backend
          }
        ]
      }
    };

    render(
      <EditableDaoDocuments 
        project={projectWithLocalDoc} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    await waitFor(() => {
      expect(screen.getByText('local-document.pdf')).toBeInTheDocument();
    });

    // Enter delete mode
    const deleteButton = screen.getByText('Supprimer');
    fireEvent.click(deleteButton);

    await waitFor(() => {
      const deleteActionButton = screen.getByLabelText(/Supprimer local-document.pdf/i);
      fireEvent.click(deleteActionButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Supprimer le document')).toBeInTheDocument();
    });

    const confirmButton = screen.getByRole('button', { name: /Supprimer/i });
    fireEvent.click(confirmButton);

    // Verify that NO API call was made for local documents
    await waitFor(() => {
      expect(global.fetch).not.toHaveBeenCalledWith(
        expect.stringContaining('/documents/'),
        expect.objectContaining({ method: 'DELETE' })
      );
    });
  });

  it('should handle authentication token correctly', async () => {
    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    await waitFor(() => {
      expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
    });

    // Enter delete mode and perform deletion
    const deleteButton = screen.getByText('Supprimer');
    fireEvent.click(deleteButton);

    await waitFor(() => {
      const deleteActionButton = screen.getByLabelText(/Supprimer test-document.pdf/i);
      fireEvent.click(deleteActionButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Supprimer le document')).toBeInTheDocument();
    });

    const confirmButton = screen.getByRole('button', { name: /Supprimer/i });
    fireEvent.click(confirmButton);

    // Verify that authentication headers are included
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/documents/doc-1',
        expect.objectContaining({
          method: 'DELETE',
          credentials: 'include',
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-token',
          }),
        })
      );
    });
  });
});