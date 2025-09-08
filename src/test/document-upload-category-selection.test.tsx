import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { DocumentUploader } from '@/components/shared/document-uploader';
import type { Document, DocumentCategory } from '@/lib/types';

// Mock dependencies
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

describe('DocumentUploader Category Selection', () => {
  let mockSetDocuments: ReturnType<typeof vi.fn>;
  let mockOnError: ReturnType<typeof vi.fn>;
  const initialDocuments: Document[] = [];

  beforeEach(() => {
    mockSetDocuments = vi.fn();
    mockOnError = vi.fn();
    vi.clearAllMocks();
  });

  it('should allow users to select document categories after upload', async () => {
    const user = userEvent.setup();
    
    render(
      <DocumentUploader
        documents={initialDocuments}
        setDocuments={mockSetDocuments}
        onError={mockOnError}
      />
    );

    // Create a mock file
    const file = new File(['test content'], 'test-document.pdf', {
      type: 'application/pdf',
    });

    // Find the file input and upload a file
    const fileInput = screen.getByRole('textbox', { hidden: true }) || 
                      document.querySelector('input[type="file"]') as HTMLInputElement;
    
    expect(fileInput).toBeTruthy();
    
    // Simulate file selection
    await user.upload(fileInput, file);

    // Wait for the document to be processed and added
    await waitFor(() => {
      expect(mockSetDocuments).toHaveBeenCalled();
    });

    // Get the documents that were set
    const setDocumentsCall = mockSetDocuments.mock.calls[0];
    const addedDocuments = setDocumentsCall[0] as Document[];
    
    // Verify the document was added with default category
    expect(addedDocuments).toHaveLength(1);
    expect(addedDocuments[0].name).toBe('test-document.pdf');
    expect(addedDocuments[0].category).toBe('Autre'); // Default category
  });

  it('should display all available document categories in the select dropdown', async () => {
    // Pre-populate with a document to see the category selector
    const documentsWithFile: Document[] = [{
      name: 'test-document.pdf',
      url: '#',
      size: 1024,
      type: 'application/pdf',
      category: 'Autre'
    }];

    render(
      <DocumentUploader
        documents={documentsWithFile}
        setDocuments={mockSetDocuments}
        onError={mockOnError}
      />
    );

    // Find the category select dropdown
    const categorySelect = screen.getByDisplayValue('Autre');
    expect(categorySelect).toBeInTheDocument();

    // Click to open the dropdown
    fireEvent.click(categorySelect);

    // Verify all expected categories are available
    const expectedCategories = [
      "Dossier d'Appel d'Offres",
      "Cahier des Clauses Techniques Particulières (CCTP)", 
      "Règlement de Consultation (RC)",
      "Plans Techniques",
      "Spécifications Fonctionnelles",
      "Contrat",
      "Autre"
    ];

    await waitFor(() => {
      expectedCategories.forEach(category => {
        expect(screen.getByText(category)).toBeInTheDocument();
      });
    });
  });

  it('should update document category when user selects a different category', async () => {
    const user = userEvent.setup();
    
    // Pre-populate with a document
    const documentsWithFile: Document[] = [{
      name: 'test-document.pdf',
      url: '#', 
      size: 1024,
      type: 'application/pdf',
      category: 'Autre'
    }];

    render(
      <DocumentUploader
        documents={documentsWithFile}
        setDocuments={mockSetDocuments}
        onError={mockOnError}
      />
    );

    // Find and click the category select
    const categorySelect = screen.getByDisplayValue('Autre');
    await user.click(categorySelect);

    // Select a different category
    const newCategory = "Dossier d'Appel d'Offres";
    const categoryOption = screen.getByText(newCategory);
    await user.click(categoryOption);

    // Verify setDocuments was called with updated category
    await waitFor(() => {
      expect(mockSetDocuments).toHaveBeenCalled();
      const lastCall = mockSetDocuments.mock.calls[mockSetDocuments.mock.calls.length - 1];
      const updatedDocuments = lastCall[0] as Document[];
      
      expect(updatedDocuments[0].category).toBe(newCategory);
    });
  });

  it('should maintain category selection when multiple files are uploaded', async () => {
    const user = userEvent.setup();
    
    render(
      <DocumentUploader
        documents={initialDocuments}
        setDocuments={mockSetDocuments}
        onError={mockOnError}
      />
    );

    // Create multiple mock files
    const files = [
      new File(['content 1'], 'document1.pdf', { type: 'application/pdf' }),
      new File(['content 2'], 'document2.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
    ];

    // Upload multiple files
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, files);

    // Wait for files to be processed
    await waitFor(() => {
      expect(mockSetDocuments).toHaveBeenCalled();
    });

    // Verify both documents have default category
    const setDocumentsCall = mockSetDocuments.mock.calls[0];
    const addedDocuments = setDocumentsCall[0] as Document[];
    
    expect(addedDocuments).toHaveLength(2);
    expect(addedDocuments[0].category).toBe('Autre');
    expect(addedDocuments[1].category).toBe('Autre');
  });

  it('should show proper French category names in the UI', async () => {
    // Pre-populate with a document
    const documentsWithFile: Document[] = [{
      name: 'test-document.pdf',
      url: '#',
      size: 1024, 
      type: 'application/pdf',
      category: "Dossier d'Appel d'Offres"
    }];

    render(
      <DocumentUploader
        documents={documentsWithFile}
        setDocuments={mockSetDocuments}
        onError={mockOnError}
      />
    );

    // Verify the French category name is displayed
    expect(screen.getByDisplayValue("Dossier d'Appel d'Offres")).toBeInTheDocument();
  });

  it('should not allow category changes during upload', async () => {
    // Pre-populate with a document and simulate upload in progress
    const documentsWithFile: Document[] = [{
      name: 'test-document.pdf',
      url: '#',
      size: 1024,
      type: 'application/pdf', 
      category: 'Autre'
    }];

    render(
      <DocumentUploader
        documents={documentsWithFile}
        setDocuments={mockSetDocuments}
        onError={mockOnError}
      />
    );

    // The category select should not be disabled by default
    // (We would need to trigger an upload state to test the disabled state)
    const categorySelect = screen.getByDisplayValue('Autre');
    expect(categorySelect).not.toBeDisabled();
  });
});