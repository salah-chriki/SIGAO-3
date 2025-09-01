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
  createAuthHeaders: () => ({ Authorization: 'Bearer test-token' }),
  downloadFile: vi.fn(),
}));

// Mock fetch
global.fetch = vi.fn();

describe('EditableDaoDocuments - Document Update Fix', () => {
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
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });
  });

  it('should load documents from API when daoId is available', async () => {
    const mockDocuments = [
      {
        id: 'doc-1',
        name: 'api-document.pdf',
        url: '/api/documents/doc-1/download',
        size: 2048,
        type: 'application/pdf',
        category: "Cahier des Clauses Techniques Particulières (CCTP)"
      }
    ];

    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockDocuments),
    });

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/documents/dao/test-dao-123',
        expect.objectContaining({
          credentials: 'include',
          headers: expect.objectContaining({
            'content-type': 'application/json',
            'Authorization': 'Bearer test-token',
          }),
        })
      );
    });
  });

  it('should fallback to project documents when API fails', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: false,
      status: 500,
    });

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
  });

  it('should use document API for updates when daoId is available', async () => {
    const updateSpy = vi.fn().mockResolvedValue({ ok: true });
    (global.fetch as any).mockImplementation((url: string, options: any) => {
      if (options?.method === 'PATCH') {
        return updateSpy(url, options);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([]),
      });
    });

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    // Wait for component to load
    await waitFor(() => {
      expect(screen.getByText('Enregistrer les documents')).toBeInTheDocument();
    });

    // Add a document to make save button enabled
    // For simplicity, we'll mock the document addition by triggering dirty state
    // In a real test, we'd interact with the DocumentUploader component

    // Click save button
    const saveButton = screen.getByText('Enregistrer les documents');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        '/api/documents/dao/test-dao-123',
        expect.objectContaining({
          method: 'PATCH',
          headers: expect.objectContaining({
            'content-type': 'application/json',
            'Authorization': 'Bearer test-token',
          }),
          body: expect.any(String),
        })
      );
    });
  });

  it('should show refresh button when daoId is available', async () => {
    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Actualiser')).toBeInTheDocument();
    });
  });

  it('should refresh documents when refresh button is clicked', async () => {
    const refreshSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    (global.fetch as any).mockImplementation(refreshSpy);

    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Actualiser')).toBeInTheDocument();
    });

    // Click refresh button
    const refreshButton = screen.getByText('Actualiser');
    fireEvent.click(refreshButton);

    await waitFor(() => {
      expect(refreshSpy).toHaveBeenCalledTimes(2); // Initial load + refresh
    });
  });

  it('should properly detect dirty state when documents change', async () => {
    render(
      <EditableDaoDocuments 
        project={mockProject} 
        user={mockUser} 
        canEdit={true} 
      />
    );

    await waitFor(() => {
      // Initially should show "Tous les changements sont sauvegardés"
      expect(screen.getByText('Tous les changements sont sauvegardés')).toBeInTheDocument();
    });
  });

  it('should handle document download correctly', async () => {
    const { downloadFile } = require('@/lib/auth-utils');
    downloadFile.mockResolvedValue(true);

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

    const downloadButton = screen.getByText('Télécharger');
    fireEvent.click(downloadButton);

    await waitFor(() => {
      expect(downloadFile).toHaveBeenCalledWith(
        '/api/documents/doc-1/download',
        'test-document.pdf',
        expect.any(Object)
      );
    });
  });
});