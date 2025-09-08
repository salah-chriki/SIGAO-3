import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DocumentCard } from '@/components/shared/document-card';
import type { Document } from '@/models/project';

// Mock the useToast hook
vi.mock('@/hooks/use-toast', () => ({
    useToast: () => ({
        toast: vi.fn()
    }),
}));

describe('DocumentCard', () => {
    const createMockDocument = (overrides: Partial<Document> = {}): Document => ({
        name: 'test-document.pdf',
        url: 'https://example.com/test-document.pdf',
        size: 1024000, // 1MB
        category: 'Contrat',
        type: 'application/pdf',
        ...overrides,
    });

    describe('Basic Rendering', () => {
        it('should render document name correctly', () => {
            const document = createMockDocument({ name: 'Important Contract.pdf' });
            render(<DocumentCard document={document} />);
            
            expect(screen.getByText('Important Contract.pdf')).toBeInTheDocument();
        });

        it('should display file size correctly', () => {
            const document = createMockDocument({ size: 2097152 }); // Exactly 2MB
            render(<DocumentCard document={document} />);
            
            expect(screen.getByText('2 MB')).toBeInTheDocument();
        });

        it('should display category badge', () => {
            const document = createMockDocument({ category: 'Plans Techniques' });
            render(<DocumentCard document={document} />);
            
            expect(screen.getByText('Plans Techniques')).toBeInTheDocument();
        });

        it('should display default category when category is undefined', () => {
            const document = createMockDocument({ category: undefined });
            render(<DocumentCard document={document} />);
            
            expect(screen.getByText('Autre')).toBeInTheDocument();
        });

        it('should render download button', () => {
            const document = createMockDocument();
            render(<DocumentCard document={document} />);
            
            const downloadButton = screen.getByRole('button');
            expect(downloadButton).toBeInTheDocument();
        });
    });

    describe('File Icons', () => {
        it('should render appropriate icon for PDF files', () => {
            const document = createMockDocument({ name: 'document.pdf' });
            render(<DocumentCard document={document} />);
            
            // Check that an icon is rendered (SVG element)
            const icon = screen.getByRole('button').querySelector('svg');
            expect(icon).toBeInTheDocument();
        });

        it('should render appropriate icon for Word files', () => {
            const document = createMockDocument({ name: 'document.docx' });
            render(<DocumentCard document={document} />);
            
            const icon = screen.getByRole('button').querySelector('svg');
            expect(icon).toBeInTheDocument();
        });

        it('should render appropriate icon for Excel files', () => {
            const document = createMockDocument({ name: 'spreadsheet.xlsx' });
            render(<DocumentCard document={document} />);
            
            const icon = screen.getByRole('button').querySelector('svg');
            expect(icon).toBeInTheDocument();
        });
    });

    describe('Download Functionality', () => {
        it('should call onDownload callback when provided', () => {
            const document = createMockDocument();
            const onDownload = vi.fn();
            
            render(<DocumentCard document={document} onDownload={onDownload} />);
            
            const downloadButton = screen.getByRole('button');
            fireEvent.click(downloadButton);
            
            expect(onDownload).toHaveBeenCalledWith(document);
        });

        it('should disable download button when URL is placeholder', () => {
            const document = createMockDocument({ url: '#' });
            render(<DocumentCard document={document} />);
            
            const downloadButton = screen.getByRole('button');
            expect(downloadButton).toBeDisabled();
        });

        it('should disable download button when URL is empty', () => {
            const document = createMockDocument({ url: '' });
            render(<DocumentCard document={document} />);
            
            const downloadButton = screen.getByRole('button');
            expect(downloadButton).toBeDisabled();
        });
    });

    describe('File Size Formatting', () => {
        it('should format bytes correctly', () => {
            const document = createMockDocument({ size: 500 });
            render(<DocumentCard document={document} />);
            
            expect(screen.getByText('500 Bytes')).toBeInTheDocument();
        });

        it('should format KB correctly', () => {
            const document = createMockDocument({ size: 1536 }); // 1.5 KB
            render(<DocumentCard document={document} />);
            
            expect(screen.getByText('1.5 KB')).toBeInTheDocument();
        });

        it('should format MB correctly', () => {
            const document = createMockDocument({ size: 2097152 }); // 2 MB
            render(<DocumentCard document={document} />);
            
            expect(screen.getByText('2 MB')).toBeInTheDocument();
        });

        it('should handle zero size', () => {
            const document = createMockDocument({ size: 0 });
            render(<DocumentCard document={document} />);
            
            expect(screen.getByText('0 Bytes')).toBeInTheDocument();
        });

        it('should handle undefined size', () => {
            const document = createMockDocument({ size: undefined });
            render(<DocumentCard document={document} />);
            
            // Should not show any size text when size is undefined
            expect(screen.queryByText(/MB|KB|Bytes/)).not.toBeInTheDocument();
        });
    });

    describe('Accessibility', () => {
        it('should have proper screen reader text for download button', () => {
            const document = createMockDocument({ name: 'important-file.pdf' });
            render(<DocumentCard document={document} />);
            
            expect(screen.getByText('Télécharger important-file.pdf')).toBeInTheDocument();
        });

        it('should have proper button role', () => {
            const document = createMockDocument();
            render(<DocumentCard document={document} />);
            
            const downloadButton = screen.getByRole('button');
            expect(downloadButton).toBeInTheDocument();
        });
    });

    describe('Custom Styling', () => {
        it('should apply custom className', () => {
            const document = createMockDocument();
            render(<DocumentCard document={document} className="custom-class" />);
            
            // The custom className is applied to the outermost div
            const cardElement = screen.getByRole('button').closest('div')?.parentElement;
            expect(cardElement).toHaveClass('custom-class');
        });
    });
});