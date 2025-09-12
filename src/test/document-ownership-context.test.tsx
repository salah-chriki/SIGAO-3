import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  DocumentOwnershipProvider, 
  useDocumentOwnership, 
  useCurrentUser, 
  useIsAdmin, 
  useDocumentPermissions 
} from '@/lib/document-ownership-context';
import { useAuthStore } from '@/stores/auth-store';
import type { User, Document } from '@/lib/types';

// Mock the auth store
vi.mock('@/stores/auth-store');

const mockUseAuthStore = vi.mocked(useAuthStore);

// Test component to access context hooks
function TestComponent({ document }: { document?: Document }) {
  const ownership = useDocumentOwnership();
  const currentUser = useCurrentUser();
  const isAdmin = useIsAdmin();
  const permissions = document ? useDocumentPermissions(document) : null;

  return (
    <div>
      <div data-testid="current-user">{currentUser?.fullName || 'No user'}</div>
      <div data-testid="is-admin">{isAdmin.toString()}</div>
      <div data-testid="context-user">{ownership.currentUser?.fullName || 'No user'}</div>
      <div data-testid="context-admin">{ownership.isAdmin.toString()}</div>
      {permissions && (
        <>
          <div data-testid="can-edit">{permissions.canEdit.toString()}</div>
          <div data-testid="can-delete">{permissions.canDelete.toString()}</div>
          <div data-testid="can-view">{permissions.canView.toString()}</div>
          <div data-testid="is-owner">{permissions.isOwner.toString()}</div>
          <div data-testid="is-admin-perm">{permissions.isAdmin.toString()}</div>
        </>
      )}
    </div>
  );
}

// Test component that uses hooks outside provider
function TestComponentOutsideProvider() {
  useDocumentOwnership();
  return <div>Should not render</div>;
}

describe('DocumentOwnershipProvider', () => {
  const mockUser: User = {
    id: 'user-1',
    fullName: 'John Doe',
    email: 'john@example.com',
    password: 'password',
    role: 'ST',
    isActive: true,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  };

  const mockAdminUser: User = {
    ...mockUser,
    id: 'admin-1',
    fullName: 'Admin User',
    email: 'admin@example.com',
    role: 'Admin',
  };

  const mockDocument: Document = {
    id: 'doc-1',
    name: 'Test Document',
    url: 'https://example.com/doc.pdf',
    uploadedBy: 'user-1',
    uploadedByUser: {
      id: 'user-1',
      name: 'John Doe',
      email: 'john@example.com',
    },
  };

  const mockDocumentOtherOwner: Document = {
    ...mockDocument,
    id: 'doc-2',
    uploadedBy: 'user-2',
    uploadedByUser: {
      id: 'user-2',
      name: 'Jane Doe',
      email: 'jane@example.com',
    },
  };

  const mockOrphanedDocument: Document = {
    ...mockDocument,
    id: 'doc-3',
    uploadedBy: undefined,
    uploadedByUser: undefined,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Provider functionality', () => {
    it('should provide current user context when user is authenticated', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      render(
        <DocumentOwnershipProvider>
          <TestComponent />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('current-user')).toHaveTextContent('John Doe');
      expect(screen.getByTestId('is-admin')).toHaveTextContent('false');
      expect(screen.getByTestId('context-user')).toHaveTextContent('John Doe');
      expect(screen.getByTestId('context-admin')).toHaveTextContent('false');
    });

    it('should provide admin context when user is admin', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockAdminUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      render(
        <DocumentOwnershipProvider>
          <TestComponent />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('current-user')).toHaveTextContent('Admin User');
      expect(screen.getByTestId('is-admin')).toHaveTextContent('true');
      expect(screen.getByTestId('context-admin')).toHaveTextContent('true');
    });

    it('should handle no authenticated user', () => {
      mockUseAuthStore.mockReturnValue({
        user: null,
        token: null,
        isAuthenticated: false,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      render(
        <DocumentOwnershipProvider>
          <TestComponent />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('current-user')).toHaveTextContent('No user');
      expect(screen.getByTestId('is-admin')).toHaveTextContent('false');
      expect(screen.getByTestId('context-user')).toHaveTextContent('No user');
    });

    it('should throw error when hooks are used outside provider', () => {
      // Suppress console.error for this test
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => {
        render(<TestComponentOutsideProvider />);
      }).toThrow('useDocumentOwnership must be used within a DocumentOwnershipProvider');

      consoleSpy.mockRestore();
    });
  });

  describe('Permission calculations', () => {
    it('should grant owner permissions when user owns document', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      render(
        <DocumentOwnershipProvider>
          <TestComponent document={mockDocument} />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('can-edit')).toHaveTextContent('true');
      expect(screen.getByTestId('can-delete')).toHaveTextContent('true');
      expect(screen.getByTestId('can-view')).toHaveTextContent('true');
      expect(screen.getByTestId('is-owner')).toHaveTextContent('true');
      expect(screen.getByTestId('is-admin-perm')).toHaveTextContent('false');
    });

    it('should deny permissions when user does not own document', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      render(
        <DocumentOwnershipProvider>
          <TestComponent document={mockDocumentOtherOwner} />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('can-edit')).toHaveTextContent('false');
      expect(screen.getByTestId('can-delete')).toHaveTextContent('false');
      expect(screen.getByTestId('can-view')).toHaveTextContent('true');
      expect(screen.getByTestId('is-owner')).toHaveTextContent('false');
      expect(screen.getByTestId('is-admin-perm')).toHaveTextContent('false');
    });

    it('should grant admin permissions regardless of ownership', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockAdminUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      render(
        <DocumentOwnershipProvider>
          <TestComponent document={mockDocumentOtherOwner} />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('can-edit')).toHaveTextContent('true');
      expect(screen.getByTestId('can-delete')).toHaveTextContent('true');
      expect(screen.getByTestId('can-view')).toHaveTextContent('true');
      expect(screen.getByTestId('is-owner')).toHaveTextContent('false');
      expect(screen.getByTestId('is-admin-perm')).toHaveTextContent('true');
    });

    it('should handle orphaned documents (no owner)', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      render(
        <DocumentOwnershipProvider>
          <TestComponent document={mockOrphanedDocument} />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('can-edit')).toHaveTextContent('false');
      expect(screen.getByTestId('can-delete')).toHaveTextContent('false');
      expect(screen.getByTestId('can-view')).toHaveTextContent('true');
      expect(screen.getByTestId('is-owner')).toHaveTextContent('false');
      expect(screen.getByTestId('is-admin-perm')).toHaveTextContent('false');
    });

    it('should allow admin to modify orphaned documents', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockAdminUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      render(
        <DocumentOwnershipProvider>
          <TestComponent document={mockOrphanedDocument} />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('can-edit')).toHaveTextContent('true');
      expect(screen.getByTestId('can-delete')).toHaveTextContent('true');
      expect(screen.getByTestId('can-view')).toHaveTextContent('true');
      expect(screen.getByTestId('is-owner')).toHaveTextContent('false');
      expect(screen.getByTestId('is-admin-perm')).toHaveTextContent('true');
    });

    it('should deny all permissions when no user is authenticated', () => {
      mockUseAuthStore.mockReturnValue({
        user: null,
        token: null,
        isAuthenticated: false,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      render(
        <DocumentOwnershipProvider>
          <TestComponent document={mockDocument} />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('can-edit')).toHaveTextContent('false');
      expect(screen.getByTestId('can-delete')).toHaveTextContent('false');
      expect(screen.getByTestId('can-view')).toHaveTextContent('true');
      expect(screen.getByTestId('is-owner')).toHaveTextContent('false');
      expect(screen.getByTestId('is-admin-perm')).toHaveTextContent('false');
    });
  });

  describe('Individual hooks', () => {
    it('should provide current user through useCurrentUser hook', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      function TestCurrentUser() {
        const user = useCurrentUser();
        return <div data-testid="hook-user">{user?.fullName || 'No user'}</div>;
      }

      render(
        <DocumentOwnershipProvider>
          <TestCurrentUser />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('hook-user')).toHaveTextContent('John Doe');
    });

    it('should provide admin status through useIsAdmin hook', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockAdminUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      function TestIsAdmin() {
        const isAdmin = useIsAdmin();
        return <div data-testid="hook-admin">{isAdmin.toString()}</div>;
      }

      render(
        <DocumentOwnershipProvider>
          <TestIsAdmin />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('hook-admin')).toHaveTextContent('true');
    });

    it('should calculate permissions through useDocumentPermissions hook', () => {
      mockUseAuthStore.mockReturnValue({
        user: mockUser,
        token: 'mock-token',
        isAuthenticated: true,
        allUsers: [],
        login: vi.fn(),
        logout: vi.fn(),
        logoutAction: vi.fn(),
        restoreSession: vi.fn(),
        fetchUsers: vi.fn(),
        addUser: vi.fn(),
        updateUser: vi.fn(),
        deleteUser: vi.fn(),
        reset: vi.fn(),
      });

      function TestDocumentPermissions() {
        const permissions = useDocumentPermissions(mockDocument);
        return (
          <div>
            <div data-testid="hook-can-edit">{permissions.canEdit.toString()}</div>
            <div data-testid="hook-is-owner">{permissions.isOwner.toString()}</div>
          </div>
        );
      }

      render(
        <DocumentOwnershipProvider>
          <TestDocumentPermissions />
        </DocumentOwnershipProvider>
      );

      expect(screen.getByTestId('hook-can-edit')).toHaveTextContent('true');
      expect(screen.getByTestId('hook-is-owner')).toHaveTextContent('true');
    });
  });
});