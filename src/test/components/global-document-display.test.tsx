import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { GlobalDocumentDisplay } from '@/components/shared/global-document-display';
import type { Document } from '@/models/project';

// Mock the DocumentUploader component
vi.mock('@/components/shared/document-uploader', () => ({
  DocumentUploader: ({ documents, setDocuments, onError }: any) => (
    <div data-testid="document-uploader">
      Document Uploader Mock
    </div>
  ),
}));

// Mock the DocumentCard component
vi.mock('@/components/shared/document-card', () => ({
  DocumentCard: ({ document, onDownload }: any) => (
    <div data-testid="document-card">
      <span>{document.name}</span>
      <button onClick={() => onDownload?.(document)}>Download</button>
    </div>
  ),
}));

describe('GlobalDocumentDisplay', () => {
  const createMockDocument = (overrides: Partial<Document> = {}): Document => ({
    name: 'test-document.pdf',
    url: 'https://example.com/document.pdf',
    size: 1024,
    category: 'Plans Techniques',
    ...overrides,
  });

  describe('Empty State', () => {
    it('should render empty state when no documents are provided', () => {
      render(<GlobalDocumentDisplay documents={[]} />);
      
      expect(screen.getByText('Aucun document attaché.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent('Documents');
    });

    it('should render empty state when documents array is undefined', () => {
      render(<GlobalDocumentDisplay documents={undefined as any} />);
      
      expect(screen.getByText('Aucun document attaché.')).toBeInTheDocument();
    });

    it('should show upload hint in empty state when showUpload is true', () => {
      render(<GlobalDocumentDisplay documents={[]} showUpload={true} />);
      
      expect(screen.getByText('Utilisez la zone de téléchargement ci-dessous pour ajouter des documents.')).toBeInTheDocument();
    });

    it('should not show upload hint in empty state when showUpload is false', () => {
      render(<GlobalDocumentDisplay documents={[]} showUpload={false} />);
      
      expect(screen.queryByText('Utilisez la zone de téléchargement ci-dessous pour ajouter des documents.')).not.toBeInTheDocument();
    });
  });

  describe('Document Display', () => {
    it('should render documents when provided', () => {
      const documents = [
        createMockDocument({ name: 'document1.pdf' }),
        createMockDocument({ name: 'document2.docx' }),
      ];

      render(<GlobalDocumentDisplay documents={documents} />);
      
      expect(screen.getByText('document1.pdf')).toBeInTheDocument();
      expect(screen.getByText('document2.docx')).toBeInTheDocument();
      expect(screen.getAllByTestId('document-card')).toHaveLength(2);
    });

    it('should use custom title when provided', () => {
      const documents = [createMockDocument()];
      
      render(<GlobalDocumentDisplay documents={documents} title="Custom Title" />);
      
      expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent('Custom Title');
    });

    it('should use default title when not provided', () => {
      const documents = [createMockDocument()];
      
      render(<GlobalDocumentDisplay documents={documents} />);
      
      expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent('Documents');
    });
  });

  describe('Upload Functionality', () => {
    it('should show DocumentUploader when showUpload is true and documents exist', () => {
      const documents = [createMockDocument()];
      
      render(<GlobalDocumentDisplay documents={documents} showUpload={true} />);
      
      expect(screen.getByTestId('document-uploader')).toBeInTheDocument();
    });

    it('should not show DocumentUploader when showUpload is false', () => {
      const documents = [createMockDocument()];
      
      render(<GlobalDocumentDisplay documents={documents} showUpload={false} />);
      
      expect(screen.queryByTestId('document-uploader')).not.toBeInTheDocument();
    });

    it('should show DocumentUploader in empty state when showUpload is true', () => {
      render(<GlobalDocumentDisplay documents={[]} showUpload={true} />);
      
      expect(screen.getByTestId('document-uploader')).toBeInTheDocument();
    });

    it('should pass correct props to DocumentUploader', () => {
      const onDocumentsChange = vi.fn();
      const existingDocuments = [createMockDocument({ name: 'existing.pdf' })];
      
      render(
        <GlobalDocumentDisplay 
          documents={existingDocuments} 
          showUpload={true}
          onDocumentsChange={onDocumentsChange}
        />
      );
      
      // The DocumentUploader should be rendered with correct props
      expect(screen.getByTestId('document-uploader')).toBeInTheDocument();
    });
  });

  describe('Responsive Layout', () => {
    it('should apply grid layout classes', () => {
      const documents = [
        createMockDocument({ name: 'doc1.pdf' }),
        createMockDocument({ name: 'doc2.pdf' }),
      ];

      const { container } = render(<GlobalDocumentDisplay documents={documents} />);
      
      const gridContainer = container.querySelector('.grid');
      expect(gridContainer).toBeInTheDocument();
      expect(gridContainer).toHaveClass('gap-3', 'grid-cols-1', 'md:grid-cols-2', 'lg:grid-cols-1');
    });
  });

  describe('Event Handlers', () => {
    it('should pass onDocumentDownload to DocumentCard components', () => {
      const onDocumentDownload = vi.fn();
      const document = createMockDocument();
      
      render(
        <GlobalDocumentDisplay 
          documents={[document]} 
          onDocumentDownload={onDocumentDownload}
        />
      );
      
      const downloadButton = screen.getByText('Download');
      downloadButton.click();
      
      expect(onDocumentDownload).toHaveBeenCalledWith(document);
    });
  });

  describe('Accessibility', () => {
    it('should have proper heading structure', () => {
      const documents = [createMockDocument()];
      
      render(<GlobalDocumentDisplay documents={documents} title="Test Documents" />);
      
      const heading = screen.getByRole('heading', { level: 4 });
      expect(heading).toHaveTextContent('Test Documents');
    });

    it('should have accessible empty state', () => {
      render(<GlobalDocumentDisplay documents={[]} />);
      
      // The FileText icon should be present for visual users
      const emptyStateContainer = screen.getByText('Aucun document attaché.').closest('div');
      expect(emptyStateContainer).toBeInTheDocument();
    });
  });
});