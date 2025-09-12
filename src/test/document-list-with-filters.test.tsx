import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DocumentListWithFilters } from '@/components/shared/document-management/document-list-with-filters';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { useAuthStore } from '@/stores/auth-store';
import type { Document, User, DocumentStats } from '@/lib/types';

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: vi.fn(),
}));

const mockUseAuthStore = vi.mocked(useAuthStore);

describe('DocumentListWithFilters', () => {
  const mockUser: User = {
    id: 'user-1',
    name: 'John Doe',
    email: 'john@example.com',
    role: 'ST',
  };

  const mockDocuments: Document[] = [
    {
      id: 'doc-1',
      name: 'Document 1.pdf',
      url: '#',
      category: 'CCTP',
      uploadedBy: 'user-1',
      uploadedByUser: {
        id: 'user-1',
        name: 'John Doe',
        email: 'john@example.com',
      },
    },
    {
      id: 'doc-2',
      name: 'Document 2.pdf',
      url: '#',
      category: 'Plans Techniques',
      uploadedBy: 'user-2',
      uploadedByUser: {
        id: 'user-2',
        name: 'Jane Smith',
        email: 'jane@example.com',
      },
    },
    {
      id: 'doc-3',
      name: 'Document 3.pdf',
      url: '#',
      category: 'RC',
      uploadedBy: 'user-1',
      uploadedByUser: {
        id: 'user-1',
        name: 'John Doe',
        email: 'john@example.com',
      },
    },
  ];

  const mockStats: DocumentStats = {
    total: 3,
    uploaded: 2,
    pending: 1,
    drafts: 0,
  };

  const mockHandlers = {
    onView: vi.fn(),
    onDownload: vi.fn(),
    onEditMetadata: vi.fn(),
    onUpdateFile: vi.fn(),
    onDelete: vi.fn(),
  };

  const renderWithProvider = (component: React.ReactElement) => {
    return render(
      <DocumentOwnershipProvider>
        {component}
      </DocumentOwnershipProvider>
    );
  };

  beforeEach(() => {
    mockUseAuthStore.mockReturnValue({
      user: mockUser,
      isAuthenticated: true,
      login: vi.fn(),
      logout: vi.fn(),
      updateUser: vi.fn(),
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    // Clear sessionStorage
    if (typeof window !== 'undefined') {
      sessionStorage.clear();
    }
  });

  describe('Basic Functionality', () => {
    it('should render document list with filters by default', () => {
      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Check that the document list header is rendered
      expect(screen.getByRole('heading', { name: /documents/i })).toBeInTheDocument();
      
      // Check that filters are rendered
      expect(screen.getByRole('tab', { name: /tous les documents/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /mes documents/i })).toBeInTheDocument();
      
      // Check that all documents are initially shown
      expect(screen.getByText('Document 1.pdf')).toBeInTheDocument();
      expect(screen.getByText('Document 2.pdf')).toBeInTheDocument();
      expect(screen.getByText('Document 3.pdf')).toBeInTheDocument();
    });

    it('should filter documents when "Mes documents" is selected', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Click on "Mes documents" filter
      await user.click(screen.getByRole('tab', { name: /mes documents/i }));

      // Should only show documents owned by current user
      expect(screen.getByText('Document 1.pdf')).toBeInTheDocument();
      expect(screen.getByText('Document 3.pdf')).toBeInTheDocument();
      expect(screen.queryByText('Document 2.pdf')).not.toBeInTheDocument();
    });

    it('should show correct document count in header', () => {
      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Check document count display
      expect(screen.getByText('3 documents')).toBeInTheDocument();
    });

    it('should update document count when filtered', async () => {
      const user = userEvent.setup();
      
      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Initially shows all documents
      expect(screen.getByText('3 documents')).toBeInTheDocument();

      // Filter to "Mes documents"
      await user.click(screen.getByRole('tab', { name: /mes documents/i }));

      // Should show filtered count
      expect(screen.getByText('2 documents (mes documents)')).toBeInTheDocument();
    });

    it('should hide filters when showFilters is false', () => {
      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          showFilters={false}
          {...mockHandlers}
        />
      );

      // Filters should not be rendered
      expect(screen.queryByRole('tab', { name: /tous les documents/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: /mes documents/i })).not.toBeInTheDocument();
    });

    it('should not render in add mode', () => {
      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="add"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Component should not render anything in add mode
      expect(screen.queryByRole('heading', { name: /documents/i })).not.toBeInTheDocument();
    });
  });

  describe('Empty States', () => {
    it('should show empty state when no documents match filter', async () => {
      const user = userEvent.setup();
      
      // Mock user with no documents
      mockUseAuthStore.mockReturnValue({
        user: { ...mockUser, id: 'user-999' },
        isAuthenticated: true,
        login: vi.fn(),
        logout: vi.fn(),
        updateUser: vi.fn(),
      });

      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Filter to "Mes documents"
      await user.click(screen.getByRole('tab', { name: /mes documents/i }));

      // Should show empty state for owned documents
      expect(screen.getByText('Aucun de vos documents trouvé')).toBeInTheDocument();
      expect(screen.getByText("Vous n'avez pas encore uploadé de documents pour ce projet.")).toBeInTheDocument();
    });

    it('should show general empty state when no documents exist', () => {
      renderWithProvider(
        <DocumentListWithFilters
          documents={[]}
          managementMode="overview"
          stats={{ total: 0, uploaded: 0, pending: 0, drafts: 0 }}
          {...mockHandlers}
        />
      );

      // Should show general empty state
      expect(screen.getByText('Aucun document trouvé')).toBeInTheDocument();
      expect(screen.getByText("Aucun document n'a été ajouté à ce projet.")).toBeInTheDocument();
    });
  });

  describe('Statistics Display', () => {
    it('should display status badges correctly', () => {
      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Check status badges
      expect(screen.getByLabelText('2 documents enregistrés')).toBeInTheDocument();
      expect(screen.getByLabelText('1 documents en attente')).toBeInTheDocument();
    });

    it('should not show badges for zero counts', () => {
      const statsWithZeros: DocumentStats = {
        total: 1,
        uploaded: 1,
        pending: 0,
        drafts: 0,
      };

      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments.slice(0, 1)}
          managementMode="overview"
          stats={statsWithZeros}
          {...mockHandlers}
        />
      );

      // Should show uploaded badge but not pending or drafts
      expect(screen.getByLabelText('1 documents enregistrés')).toBeInTheDocument();
      expect(screen.queryByLabelText(/documents en attente/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/brouillons/)).not.toBeInTheDocument();
    });
  });

  describe('Filter Count Calculation', () => {
    it('should use allDocuments prop for filter counts when provided', () => {
      const allDocuments = [...mockDocuments, {
        id: 'doc-4',
        name: 'Document 4.pdf',
        url: '#',
        uploadedBy: 'user-1',
        uploadedByUser: mockUser,
      }];

      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments} // Only 3 documents displayed
          allDocuments={allDocuments} // 4 documents for filter counts
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Filter counts should be based on allDocuments (4 total, 3 owned)
      expect(screen.getByRole('tab', { name: /tous les documents \(4\)/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /mes documents \(3\)/i })).toBeInTheDocument();
    });

    it('should use documents prop for filter counts when allDocuments not provided', () => {
      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Filter counts should be based on documents prop (3 total, 2 owned)
      expect(screen.getByRole('tab', { name: /tous les documents \(3\)/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /mes documents \(2\)/i })).toBeInTheDocument();
    });
  });

  describe('Session Persistence', () => {
    it('should persist filter selection across component remounts', async () => {
      const user = userEvent.setup();
      
      // First render
      const { unmount } = renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Select "Mes documents"
      await user.click(screen.getByRole('tab', { name: /mes documents/i }));

      // Unmount and remount
      unmount();
      renderWithProvider(
        <DocumentListWithFilters
          documents={mockDocuments}
          managementMode="overview"
          stats={mockStats}
          {...mockHandlers}
        />
      );

      // Should remember the filter selection
      const myDocumentsTab = screen.getByRole('tab', { name: /mes documents/i });
      expect(myDocumentsTab).toHaveAttribute('data-state', 'active');
      
      // Should show filtered documents
      expect(screen.getByText('Document 1.pdf')).toBeInTheDocument();
      expect(screen.getByText('Document 3.pdf')).toBeInTheDocument();
      expect(screen.queryByText('Document 2.pdf')).not.toBeInTheDocument();
    });
  });
});