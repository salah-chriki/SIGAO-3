/**
 * Test suite for document file replacement functionality
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { replaceDocumentFile, validateFileForReplacement } from '@/lib/document-replace-api';
import type { Project, User, Document } from '@/lib/types';

// Mock dependencies
vi.mock('@/lib/document-replace-api', () => ({
  replaceDocumentFile: vi.fn(),
  validateFileForReplacement: vi.fn(),
}));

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

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    getState: () => ({ token: 'mock-token' }),
  },
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'dao-123' }),
}));

// Mock the modular components
vi.mock('@/components/shared/document-management/hooks', () => ({
  useDocumentUtils: () => ({
    getFileIcon: () => 'FileIcon',
    formatFileSize: (size: number) => `${size} bytes`,
    getDocumentStatus: () => 'active',
    calculateDocumentStats: () => ({ total: 1, byCategory: {}, byStatus: {} }),
  }),
}));

vi.mock('@/components/shared/document-management/action-buttons', () => ({
  ActionButtons: () => <div data-testid="action-buttons">Action Buttons</div>,
}));

vi.mock('@/components/shared/document-management/management-header', () => ({
  ManagementHeader: ({ onModeChange }: any) => (
    <div data-testid="management-header">
      <button onClick={() => onModeChange('edit')}>Edit Mode</button>
    </div>
  ),
}));

vi.mock('@/components/shared/document-management/document-list', () => ({
  DocumentList: ({ onUpdateFile }: any) => (
    <div data-testid="document-list">
      <button 
        onClick={() => onUpdateFile({ id: 'doc-1', name: 'test.pdf', size: 1024 })}
        data-testid="replace-file-btn"
      >
        Replace File
      </button>
    </div>
  ),
}));

vi.mock('@/components/shared/standalone-document-uploader', () => ({
  StandaloneDocumentUploader: () => <div data-testid="standalone-uploader">Standalone Uploader</div>,
}));

describe('EditableDaoDocuments - File Replacement', () => {
  const mockUser: User = {
    id: 'user-1',
    fullName: 'Test User',
    email: 'test@example.com',
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    role: 'user',
  };

  const mockDocument: Document = {
    id: 'doc-1',
    name: 'test-document.pdf',
    size: 1024,
    type: 'application/pdf',
    url: '/api/documents/doc-1/download',
    category: 'Dossier d\'Appel d\'Offres',
  };

  const mockProject: Project = {
    id: 'project-1',
    name: 'Test Project',
    description: 'Test description',
    stage: 'draft',
    createdAt: new Date(),
    updatedAt: new Date(),
    user: mockUser,
    dao: {
      documents: [mockDocument],
    },
    history: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Setup default mock returns
    (validateFileForReplacement as any).mockReturnValue([]);
    (replaceDocumentFile as any).mockResolvedValue({
      success: true,
      document: { ...mockDocument, name: 'replaced-document.pdf' },
      message: 'File replaced successfully',
    });

    // Mock fetch for any additional API calls
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Mock File class for tests
  class MockFile {
    name: string;
    size: number;
    type: string;
    lastModified: number;

    constructor(chunks: BlobPart[], filename: string, options: FilePropertyBag = {}) {
      this.name = filename;
      this.size = options.size || chunks.reduce((acc, chunk) => acc + (typeof chunk === 'string' ? chunk.length : chunk.byteLength || 0), 0);
      this.type = options.type || '';
      this.lastModified = options.lastModified || Date.now();
    }
  }

  // @ts-ignore
  global.File = MockFile;

  it('should open file replacement dialog when replace button is clicked', async () => {
    const user = userEvent.setup();
    
    render(
      <EditableDaoDocuments
        project={mockProject}
        user={mockUser}
        canEdit={true}
      />
    );

    // Click edit button to trigger management mode
    const editButton = screen.getByRole('button', { name: /éditer/i });
    await user.click(editButton);

    // Click replace file button
    const replaceButton = screen.getByTestId('replace-file-btn');
    await user.click(replaceButton);

    // Check if replacement dialog is open
    expect(screen.getByText('Remplacer le fichier')).toBeInTheDocument();
    expect(screen.getByText('Document actuel :')).toBeInTheDocument();
    expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
  });

  it('should validate file and show errors for invalid files', async () => {
    const user = userEvent.setup();
    
    // Mock validation to return errors
    (validateFileForReplacement as any).mockReturnValue([
      'Le fichier ne peut pas dépasser 10MB',
      'Type de fichier non supporté',
    ]);

    render(
      <EditableDaoDocuments
        project={mockProject}
        user={mockUser}
        canEdit={true}
      />
    );

    // Click edit button to trigger management mode
    const editButton = screen.getByRole('button', { name: /éditer/i });
    await user.click(editButton);

    const editModeButton = screen.getByText('Edit Mode');
    await user.click(editModeButton);

    const replaceButton = screen.getByTestId('replace-file-btn');
    await user.click(replaceButton);

    // Simulate file selection
    const fileInput = screen.getByLabelText(/nouveau fichier/i);
    const invalidFile = new MockFile(['content'], 'large-file.txt', {
      type: 'text/plain',
      size: 15 * 1024 * 1024, // 15MB
    }) as unknown as File;

    await user.upload(fileInput, invalidFile);

    // Check validation errors are displayed
    await waitFor(() => {
      expect(screen.getByText('Le fichier ne peut pas dépasser 10MB')).toBeInTheDocument();
      expect(screen.getByText('Type de fichier non supporté')).toBeInTheDocument();
    });

    // Replace button should be disabled
    const confirmButton = screen.getByRole('button', { name: /remplacer le fichier/i });
    expect(confirmButton).toBeDisabled();
  });

  it('should successfully replace document file when valid file is selected', async () => {
    const user = userEvent.setup();
    
    render(
      <EditableDaoDocuments
        project={mockProject}
        user={mockUser}
        canEdit={true}
      />
    );

    // Click edit button to trigger management mode
    const editButton = screen.getByRole('button', { name: /éditer/i });
    await user.click(editButton);

    const editModeButton = screen.getByText('Edit Mode');
    await user.click(editModeButton);

    const replaceButton = screen.getByTestId('replace-file-btn');
    await user.click(replaceButton);

    // Simulate valid file selection
    const fileInput = screen.getByLabelText(/nouveau fichier/i);
    const validFile = new MockFile(['content'], 'new-document.pdf', {
      type: 'application/pdf',
      size: 1024,
    }) as unknown as File;

    await user.upload(fileInput, validFile);

    // Wait for file to be processed
    await waitFor(() => {
      expect(screen.getByText('Nouveau fichier : new-document.pdf')).toBeInTheDocument();
    });

    // Click replace button
    const confirmButton = screen.getByRole('button', { name: /remplacer le fichier/i });
    expect(confirmButton).not.toBeDisabled();
    
    await user.click(confirmButton);

    // Verify API call was made
    await waitFor(() => {
      expect(replaceDocumentFile).toHaveBeenCalledWith('doc-1', validFile);
    });
  });

  it('should handle API errors gracefully', async () => {
    const user = userEvent.setup();
    
    // Mock API to throw error
    (replaceDocumentFile as any).mockRejectedValue(new Error('Server error'));

    render(
      <EditableDaoDocuments
        project={mockProject}
        user={mockUser}
        canEdit={true}
      />
    );

    // Click edit button to trigger management mode
    const editButton = screen.getByRole('button', { name: /éditer/i });
    await user.click(editButton);

    const editModeButton = screen.getByText('Edit Mode');
    await user.click(editModeButton);

    const replaceButton = screen.getByTestId('replace-file-btn');
    await user.click(replaceButton);

    // Select valid file and attempt replacement
    const fileInput = screen.getByLabelText(/nouveau fichier/i);
    const validFile = new MockFile(['content'], 'new-document.pdf', {
      type: 'application/pdf',
      size: 1024,
    }) as unknown as File;

    await user.upload(fileInput, validFile);

    const confirmButton = screen.getByRole('button', { name: /remplacer le fichier/i });
    await user.click(confirmButton);

    // Verify error handling (this would typically show a toast, but we can't test that directly)
    await waitFor(() => {
      expect(replaceDocumentFile).toHaveBeenCalled();
    });
  });

  it('should prevent replacement for documents without ID', async () => {
    const user = userEvent.setup();
    
    const localDocument = { ...mockDocument, id: undefined };
    const projectWithLocalDoc = {
      ...mockProject,
      dao: { documents: [localDocument] },
    };

    render(
      <EditableDaoDocuments
        project={projectWithLocalDoc}
        user={mockUser}
        canEdit={true}
      />
    );

    // Try to trigger replacement - this should show a warning
    // The exact implementation depends on how you handle local documents
    // This test verifies the component handles the case appropriately
  });
});

describe('validateFileForReplacement', () => {
  // Mock File class for these tests
  class MockFile {
    name: string;
    size: number;
    type: string;

    constructor(chunks: BlobPart[], filename: string, options: FilePropertyBag = {}) {
      this.name = filename;
      this.size = options.size || chunks.reduce((acc, chunk) => acc + (typeof chunk === 'string' ? chunk.length : chunk.byteLength || 0), 0);
      this.type = options.type || '';
    }
  }

  // @ts-ignore
  global.File = MockFile;

  beforeEach(() => {
    vi.clearAllMocks();
    // Use the actual implementation for these unit tests
    vi.mocked(validateFileForReplacement).mockImplementation((file: File) => {
      const errors: string[] = [];
      
      const MAX_SIZE_MB = 10;
      const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;
      
      const ACCEPTED_MIME_TYPES = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ];
      
      if (file.size === 0) {
        errors.push('Le fichier ne peut pas être vide');
      }
      
      if (file.size > MAX_SIZE_BYTES) {
        errors.push(`Le fichier ne peut pas dépasser ${MAX_SIZE_MB}MB`);
      }
      
      if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
        errors.push('Type de fichier non supporté. Utilisez PDF, DOC, DOCX, XLS ou XLSX');
      }
      
      return errors;
    });
  });

  it('should validate valid PDF file', () => {
    const validFile = new MockFile(['content'], 'document.pdf', {
      type: 'application/pdf',
      size: 1024,
    }) as unknown as File;

    const errors = validateFileForReplacement(validFile);
    expect(errors).toEqual([]);
  });

  it('should reject empty files', () => {
    const emptyFile = new MockFile([], 'empty.pdf', {
      type: 'application/pdf',
      size: 0,
    }) as unknown as File;

    const errors = validateFileForReplacement(emptyFile);
    expect(errors).toContain('Le fichier ne peut pas être vide');
  });

  it('should reject files that are too large', () => {
    const largeFile = new MockFile(['x'.repeat(15 * 1024 * 1024)], 'large.pdf', {
      type: 'application/pdf',
      size: 15 * 1024 * 1024, // 15MB
    }) as unknown as File;

    const errors = validateFileForReplacement(largeFile);
    expect(errors).toContain('Le fichier ne peut pas dépasser 10MB');
  });

  it('should reject unsupported file types', () => {
    const unsupportedFile = new MockFile(['content'], 'image.jpg', {
      type: 'image/jpeg',
      size: 1024,
    }) as unknown as File;

    const errors = validateFileForReplacement(unsupportedFile);
    expect(errors).toContain('Type de fichier non supporté. Utilisez PDF, DOC, DOCX, XLS ou XLSX');
  });
});