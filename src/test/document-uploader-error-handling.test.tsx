/**
 * Integration tests for DocumentUploader error handling
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DocumentUploader } from '@/components/shared/document-uploader';
import type { Document, DocumentUploaderRef } from '@/lib/types';
import { useRef, useState } from 'react';

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn()
  })
}));

// Test wrapper component
function TestWrapper() {
  const ref = useRef<DocumentUploaderRef>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [errors, setErrors] = useState<any[]>([]);

  const handleError = (errorList: any[]) => {
    setErrors(errorList);
  };

  return (
    <div>
      <DocumentUploader
        ref={ref}
        documents={documents}
        setDocuments={setDocuments}
        onError={handleError}
        preserveStateOnError={true}
      />
      <div data-testid="error-count">{errors.length}</div>
      <button 
        data-testid="retry-button" 
        onClick={() => ref.current?.retryFailedUploads()}
      >
        Retry
      </button>
      <button 
        data-testid="clear-button" 
        onClick={() => ref.current?.clearErrors()}
      >
        Clear
      </button>
    </div>
  );
}

describe('DocumentUploader Error Handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should display error for oversized file', async () => {
    render(<TestWrapper />);
    
    // Create a large file (over 10MB)
    const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large.pdf', {
      type: 'application/pdf'
    });
    
    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;
    
    // Mock the files property
    Object.defineProperty(input, 'files', {
      value: [largeFile],
      writable: false,
    });
    
    fireEvent.change(input);
    
    await waitFor(() => {
      expect(screen.getByText(/Erreurs de téléversement/)).toBeInTheDocument();
      expect(screen.getByText(/dépasse la taille maximale/)).toBeInTheDocument();
    });
    
    // Check error count
    expect(screen.getByTestId('error-count')).toHaveTextContent('1');
  });

  it('should display error for unsupported file type', async () => {
    render(<TestWrapper />);
    
    // Create an unsupported file
    const unsupportedFile = new File(['content'], 'document.txt', {
      type: 'text/plain'
    });
    
    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;
    
    Object.defineProperty(input, 'files', {
      value: [unsupportedFile],
      writable: false,
    });
    
    fireEvent.change(input);
    
    await waitFor(() => {
      expect(screen.getByText(/type non supporté/)).toBeInTheDocument();
    });
  });

  it('should detect duplicate files', async () => {
    render(<TestWrapper />);
    
    // Create duplicate files
    const file1 = new File(['content'], 'document.pdf', { type: 'application/pdf' });
    const file2 = new File(['content'], 'document.pdf', { type: 'application/pdf' });
    
    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;
    
    Object.defineProperty(input, 'files', {
      value: [file1, file2],
      writable: false,
    });
    
    fireEvent.change(input);
    
    await waitFor(() => {
      expect(screen.getByText(/déjà été ajouté/)).toBeInTheDocument();
    });
  });

  it('should clear errors when clear button is clicked', async () => {
    render(<TestWrapper />);
    
    // First, create an error
    const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large.pdf', {
      type: 'application/pdf'
    });
    
    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;
    
    Object.defineProperty(input, 'files', {
      value: [largeFile],
      writable: false,
    });
    
    fireEvent.change(input);
    
    await waitFor(() => {
      expect(screen.getByTestId('error-count')).toHaveTextContent('1');
    });
    
    // Clear errors
    fireEvent.click(screen.getByTestId('clear-button'));
    
    await waitFor(() => {
      expect(screen.getByTestId('error-count')).toHaveTextContent('0');
    });
  });

  it('should show retry button for failed uploads', async () => {
    render(<TestWrapper />);
    
    // Create an error condition
    const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large.pdf', {
      type: 'application/pdf'
    });
    
    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;
    
    Object.defineProperty(input, 'files', {
      value: [largeFile],
      writable: false,
    });
    
    fireEvent.change(input);
    
    await waitFor(() => {
      expect(screen.getByText('Réessayer')).toBeInTheDocument();
    });
  });

  it('should accept valid files without errors', async () => {
    render(<TestWrapper />);
    
    // Create a valid file
    const validFile = new File(['content'], 'document.pdf', {
      type: 'application/pdf'
    });
    
    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;
    
    Object.defineProperty(input, 'files', {
      value: [validFile],
      writable: false,
    });
    
    fireEvent.change(input);
    
    await waitFor(() => {
      expect(screen.getByTestId('error-count')).toHaveTextContent('0');
    });
    
    // Should show the uploaded document
    expect(screen.getByText('document.pdf')).toBeInTheDocument();
  });
});