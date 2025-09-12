import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DocumentFilters, useDocumentFilter, useDocumentFilterState } from '@/components/shared/document-management/document-filters';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { useAuthStore } from '@/stores/auth-store';
import type { Document, User } from '@/lib/types';

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: vi.fn(),
}));

const mockUseAuthStore = vi.mocked(useAuthStore);

describe('DocumentFilters', () => {
  const mockUser: User = {
    id: 'user-1',
    name: 'John Doe',
    email: 'john@example.com',
    role: 'ST',
  };

  const mockDocuments: Document[] = [
    {
      id: 'doc-1',
      name: 'Document 1',
      url: '#',
      uploadedBy: 'user-1',
      uploadedByUser: {
        id: 'user-1',
        name: 'John Doe',
        email: 'john@example.com',
      },
    },
    {
      id: 'doc-2',
      name: 'Document 2',
      url: '#',
      uploadedBy: 'user-2',
      uploadedByUser: {
        id: 'user-2',
        name: 'Jane Smith',
        email: 'jane@example.com',
      },
    },
    {
      id: 'doc-3',
      name: 'Document 3',
      url: '#',
      uploadedBy: 'user-1',
      uploadedByUser: {
        id: 'user-1',
        name: 'John Doe',
        email: 'john@example.com',
      },
    },
    {
      id: 'doc-4',
      name: 'Document 4',
      url: '#',
      uploadedBy: 'user-3',
      uploadedByUser: {
        id: 'user-3',
        name: 'Bob Wilson',
        email: 'bob@example.com',
      },
    },
  ];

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

  describe('DocumentFilters Component', () => {
    it('should render filter tabs with correct document counts', () => {
      const mockOnFilterChange = vi.fn();

      renderWithProvider(
        <DocumentFilters
          currentFilter="all"
          onFilterChange={mockOnFilterChange}
          documents={mockDocuments}
        />
      );

      // Check that both filter options are rendered
      expect(screen.getByRole('tab', { name: /tous les documents \(4\)/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /mes documents \(2\)/i })).toBeInTheDocument();

      // Check document count badges
      expect(screen.getByText('4')).toBeInTheDocument(); // Total count
      expect(screen.getByText('2')).toBeInTheDocument(); // Owned count
    });

    it('should call onFilterChange when filter is changed', async () => {
      const user = userEvent.setup();
      const mockOnFilterChange = vi.fn();

      renderWithProvider(
        <DocumentFilters
          currentFilter="all"
          onFilterChange={mockOnFilterChange}
          documents={mockDocuments}
        />
      );

      // Click on "Mes documents" tab
      const myDocumentsTab = screen.getByRole('tab', { name: /mes documents \(2\)/i });
      await user.click(myDocumentsTab);

      expect(mockOnFilterChange).toHaveBeenCalledWith('mine');
    });

    it('should show correct active filter', () => {
      const mockOnFilterChange = vi.fn();

      renderWithProvider(
        <DocumentFilters
          currentFilter="mine"
          onFilterChange={mockOnFilterChange}
          documents={mockDocuments}
        />
      );

      // Check that "Mes documents" tab is selected
      const myDocumentsTab = screen.getByRole('tab', { name: /mes documents \(2\)/i });
      expect(myDocumentsTab).toHaveAttribute('data-state', 'active');
    });

    it('should disable "Mes documents" tab when user is not authenticated', () => {
      mockUseAuthStore.mockReturnValue({
        user: null,
        isAuthenticated: false,
        login: vi.fn(),
        logout: vi.fn(),
        updateUser: vi.fn(),
      });

      const mockOnFilterChange = vi.fn();

      renderWithProvider(
        <DocumentFilters
          currentFilter="all"
          onFilterChange={mockOnFilterChange}
          documents={mockDocuments}
        />
      );

      // Check that "Mes documents" tab is disabled
      const myDocumentsTab = screen.getByRole('tab', { name: /mes documents \(0\)/i });
      expect(myDocumentsTab).toBeDisabled();
    });

    it('should show zero count for owned documents when user is not authenticated', () => {
      mockUseAuthStore.mockReturnValue({
        user: null,
        isAuthenticated: false,
        login: vi.fn(),
        logout: vi.fn(),
        updateUser: vi.fn(),
      });

      const mockOnFilterChange = vi.fn();

      renderWithProvider(
        <DocumentFilters
          currentFilter="all"
          onFilterChange={mockOnFilterChange}
          documents={mockDocuments}
        />
      );

      // Check document counts
      expect(screen.getByRole('tab', { name: /tous les documents \(4\)/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /mes documents \(0\)/i })).toBeInTheDocument();
    });

    it('should handle empty documents array', () => {
      const mockOnFilterChange = vi.fn();

      renderWithProvider(
        <DocumentFilters
          currentFilter="all"
          onFilterChange={mockOnFilterChange}
          documents={[]}
        />
      );

      // Check that counts are zero
      expect(screen.getByRole('tab', { name: /tous les documents \(0\)/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /mes documents \(0\)/i })).toBeInTheDocument();
    });

    it('should apply custom className', () => {
      const mockOnFilterChange = vi.fn();

      const { container } = renderWithProvider(
        <DocumentFilters
          currentFilter="all"
          onFilterChange={mockOnFilterChange}
          documents={mockDocuments}
          className="custom-class"
        />
      );

      expect(container.firstChild).toHaveClass('custom-class');
    });
  });

  describe('useDocumentFilter Hook', () => {
    const TestComponent = ({ filterType }: { filterType: 'all' | 'mine' }) => {
      const filteredDocuments = useDocumentFilter(mockDocuments, filterType);
      return (
        <div>
          <div data-testid="filtered-count">{filteredDocuments.length}</div>
          {filteredDocuments.map(doc => (
            <div key={doc.id} data-testid={`doc-${doc.id}`}>
              {doc.name}
            </div>
          ))}
        </div>
      );
    };

    it('should return all documents when filter is "all"', () => {
      renderWithProvider(<TestComponent filterType="all" />);

      expect(screen.getByTestId('filtered-count')).toHaveTextContent('4');
      expect(screen.getByTestId('doc-doc-1')).toBeInTheDocument();
      expect(screen.getByTestId('doc-doc-2')).toBeInTheDocument();
      expect(screen.getByTestId('doc-doc-3')).toBeInTheDocument();
      expect(screen.getByTestId('doc-doc-4')).toBeInTheDocument();
    });

    it('should return only owned documents when filter is "mine"', () => {
      renderWithProvider(<TestComponent filterType="mine" />);

      expect(screen.getByTestId('filtered-count')).toHaveTextContent('2');
      expect(screen.getByTestId('doc-doc-1')).toBeInTheDocument();
      expect(screen.getByTestId('doc-doc-3')).toBeInTheDocument();
      expect(screen.queryByTestId('doc-doc-2')).not.toBeInTheDocument();
      expect(screen.queryByTestId('doc-doc-4')).not.toBeInTheDocument();
    });

    it('should return empty array when filter is "mine" and user is not authenticated', () => {
      mockUseAuthStore.mockReturnValue({
        user: null,
        isAuthenticated: false,
        login: vi.fn(),
        logout: vi.fn(),
        updateUser: vi.fn(),
      });

      renderWithProvider(<TestComponent filterType="mine" />);

      expect(screen.getByTestId('filtered-count')).toHaveTextContent('0');
    });
  });

  describe('useDocumentFilterState Hook', () => {
    const TestComponent = ({ initialFilter }: { initialFilter?: 'all' | 'mine' }) => {
      const [filter, setFilter] = useDocumentFilterState(initialFilter);
      return (
        <div>
          <div data-testid="current-filter">{filter}</div>
          <button onClick={() => setFilter('all')} data-testid="set-all">
            Set All
          </button>
          <button onClick={() => setFilter('mine')} data-testid="set-mine">
            Set Mine
          </button>
        </div>
      );
    };

    it('should initialize with default filter "all"', () => {
      renderWithProvider(<TestComponent />);

      expect(screen.getByTestId('current-filter')).toHaveTextContent('all');
    });

    it('should initialize with provided initial filter', () => {
      renderWithProvider(<TestComponent initialFilter="mine" />);

      expect(screen.getByTestId('current-filter')).toHaveTextContent('mine');
    });

    it('should update filter state when setFilter is called', async () => {
      const user = userEvent.setup();
      renderWithProvider(<TestComponent />);

      expect(screen.getByTestId('current-filter')).toHaveTextContent('all');

      await user.click(screen.getByTestId('set-mine'));
      expect(screen.getByTestId('current-filter')).toHaveTextContent('mine');

      await user.click(screen.getByTestId('set-all'));
      expect(screen.getByTestId('current-filter')).toHaveTextContent('all');
    });

    it('should persist filter state to sessionStorage', async () => {
      const user = userEvent.setup();
      renderWithProvider(<TestComponent />);

      await user.click(screen.getByTestId('set-mine'));

      // Check that sessionStorage was updated
      expect(sessionStorage.getItem('documentFilter')).toBe('mine');
    });

    it('should restore filter state from sessionStorage', () => {
      // Pre-populate sessionStorage
      sessionStorage.setItem('documentFilter', 'mine');

      renderWithProvider(<TestComponent />);

      expect(screen.getByTestId('current-filter')).toHaveTextContent('mine');
    });

    it('should ignore invalid values from sessionStorage', () => {
      // Set invalid value in sessionStorage
      sessionStorage.setItem('documentFilter', 'invalid');

      renderWithProvider(<TestComponent initialFilter="mine" />);

      // Should fall back to initial filter
      expect(screen.getByTestId('current-filter')).toHaveTextContent('mine');
    });
  });
});