import React from 'react';
import { render, screen } from '@testing-library/react';
import { OwnershipBadge } from '../ownership-badge';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import type { Document } from '@/lib/types';

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: () => ({
    user: {
      id: 'user-1',
      name: 'John Doe',
      email: 'john@example.com',
      role: 'ST'
    }
  })
}));

// Test documents
const ownedDocument: Document = {
  id: 'doc-1',
  name: 'owned-document.pdf',
  url: '#',
  uploadedBy: 'user-1',
  uploadedByUser: {
    id: 'user-1',
    name: 'John Doe',
    email: 'john@example.com'
  }
};

const otherUserDocument: Document = {
  id: 'doc-2',
  name: 'other-document.pdf',
  url: '#',
  uploadedBy: 'user-2',
  uploadedByUser: {
    id: 'user-2',
    name: 'Jane Smith',
    email: 'jane@example.com'
  }
};

const orphanedDocument: Document = {
  id: 'doc-3',
  name: 'orphaned-document.pdf',
  url: '#',
  uploadedBy: undefined,
  uploadedByUser: undefined
};

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <DocumentOwnershipProvider>
    {children}
  </DocumentOwnershipProvider>
);

describe('OwnershipBadge', () => {
  it('should display "You" badge for documents owned by current user', () => {
    render(
      <TestWrapper>
        <OwnershipBadge document={ownedDocument} />
      </TestWrapper>
    );

    expect(screen.getByText('Votre')).toBeInTheDocument();
    expect(screen.getByLabelText('Document que vous possédez')).toBeInTheDocument();
  });

  it('should display owner name for documents owned by others', () => {
    render(
      <TestWrapper>
        <OwnershipBadge document={otherUserDocument} variant="compact" />
      </TestWrapper>
    );

    expect(screen.getByText('Jane Smith')).toBeInTheDocument();
    expect(screen.getByLabelText('Document possédé par Jane Smith')).toBeInTheDocument();
  });

  it('should display orphaned indicator for documents without owner', () => {
    render(
      <TestWrapper>
        <OwnershipBadge document={orphanedDocument} />
      </TestWrapper>
    );

    expect(screen.getByText('Orphaned')).toBeInTheDocument();
    expect(screen.getByLabelText('Document sans propriétaire')).toBeInTheDocument();
  });

  it('should display "No Owner" in detailed variant for orphaned documents', () => {
    render(
      <TestWrapper>
        <OwnershipBadge document={orphanedDocument} variant="detailed" />
      </TestWrapper>
    );

    expect(screen.getByText('No Owner')).toBeInTheDocument();
  });

  it('should display owner name and email in detailed variant', () => {
    render(
      <TestWrapper>
        <OwnershipBadge document={otherUserDocument} variant="detailed" />
      </TestWrapper>
    );

    expect(screen.getByText('Jane Smith')).toBeInTheDocument();
    expect(screen.getByText('jane@example.com')).toBeInTheDocument();
  });
});