import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DocumentUploader } from '@/components/shared/document-uploader';
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { useAuthStore } from '@/stores/auth-store';
import type { Document } from '@/lib/types';

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: vi.fn()
}));

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn()
  })
}));

describe('Document Upload Ownership Features', () => {
  const mockUser = {
    id: 'user-1',
    fullName: 'John Doe',
    email: 'john@example.com',
    role: 'Admin' as const,
    isActive: true,
    createdAt: '2023-01-01',
    updatedAt: '2023-01-01',
    password: 'password'
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('DocumentUploader with ownership context', () => {
    it('should show ownership information when user is authenticated', () => {
      (useAuthStore as any).mockReturnValue({ user: mockUser });

      const mockSetDocuments = vi.fn();
      const documents: Document[] = [];

      render(
        <DocumentOwnershipProvider>
          <DocumentUploader 
            documents={documents} 
            setDocuments={mockSetDocuments} 
          />
        </DocumentOwnershipProvider>
      );

      // Should show ownership information
      expect(screen.getByText(/Les documents téléversés vous appartiendront en tant que/)).toBeInTheDocument();
      expect(screen.getByText('John Doe')).toBeInTheDocument();
    });

    it('should show authentication warning when user is not authenticated', () => {
      (useAuthStore as any).mockReturnValue({ user: null });

      const mockSetDocuments = vi.fn();
      const documents: Document[] = [];

      render(
        <DocumentOwnershipProvider>
          <DocumentUploader 
            documents={documents} 
            setDocuments={mockSetDocuments} 
          />
        </DocumentOwnershipProvider>
      );

      // Should show authentication warning
      expect(screen.getByText('Vous devez être connecté pour téléverser des documents.')).toBeInTheDocument();
      expect(screen.getByText('Connexion requise pour téléverser')).toBeInTheDocument();
    });

    it('should work without ownership context (backward compatibility)', () => {
      const mockSetDocuments = vi.fn();
      const documents: Document[] = [];

      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={mockSetDocuments} 
        />
      );

      // Should render without errors and show normal upload interface
      expect(screen.getByText('Glissez-déposez ou cliquez pour téléverser')).toBeInTheDocument();
      expect(screen.getByText('PDF, DOC, DOCX, XLS, XLSX (Max 10MB)')).toBeInTheDocument();
    });
  });

  describe('StandaloneDocumentUploader with ownership context', () => {
    it('should show ownership information when user is authenticated', () => {
      (useAuthStore as any).mockReturnValue({ user: mockUser });

      render(
        <DocumentOwnershipProvider>
          <StandaloneDocumentUploader 
            daoId="dao-1"
          />
        </DocumentOwnershipProvider>
      );

      // Should show ownership information
      expect(screen.getByText(/Les documents téléversés vous appartiendront en tant que/)).toBeInTheDocument();
      expect(screen.getByText('John Doe')).toBeInTheDocument();
    });

    it('should show authentication warning when user is not authenticated', () => {
      (useAuthStore as any).mockReturnValue({ user: null });

      render(
        <DocumentOwnershipProvider>
          <StandaloneDocumentUploader 
            daoId="dao-1"
          />
        </DocumentOwnershipProvider>
      );

      // Should show authentication warning
      expect(screen.getByText('Vous devez être connecté pour téléverser des documents.')).toBeInTheDocument();
      expect(screen.getByText('Connexion requise pour téléverser')).toBeInTheDocument();
    });

    it('should work without ownership context (backward compatibility)', () => {
      render(
        <StandaloneDocumentUploader 
          daoId="dao-1"
        />
      );

      // Should render without errors and show normal upload interface
      expect(screen.getByText('Glissez-déposez ou cliquez pour téléverser')).toBeInTheDocument();
      expect(screen.getByText('PDF, DOC, DOCX, XLS, XLSX (Max 10MB)')).toBeInTheDocument();
    });
  });
});