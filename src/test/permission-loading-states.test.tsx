import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  usePermissionLoading, 
  useBulkPermissionLoading
} from '@/hooks/use-permission-loading';
import {
  useDocumentOperationsWithLoading,
  usePermissionValidation
} from '@/hooks/use-document-operations-with-loading';
import { 
  BulkOperationProgress,
  PermissionLoadingIndicator,
  PermissionValidationStatus
} from '@/components/shared/document-management';
import type { Document } from '@/lib/types';

// Mock the error handling hook
vi.mock('@/lib/error-handling', () => ({
  usePermissionErrors: () => ({
    handlePermissionError: vi.fn(),
    clearError: vi.fn(),
    currentError: null,
  }),
}));

const mockDocument: Document = {
  id: 'test-doc-1',
  name: 'Test Document.pdf',
  category: 'DossierAppelOffres',
  size: 1024000,
  uploadedAt: '2024-01-15T10:00:00Z',
  url: '#'
};

describe('usePermissionLoading', () => {
  let TestComponent: React.FC;
  let hookResult: any;

  beforeEach(() => {
    TestComponent = () => {
      hookResult = usePermissionLoading();
      return (
        <div>
          <button 
            onClick={() => hookResult.setPermissionLoading(true, 'doc-1')}
            data-testid="start-permission-loading"
          >
            Start Permission Loading
          </button>
          <button 
            onClick={() => hookResult.setActionLoading(true, 'edit', 'doc-1')}
            data-testid="start-action-loading"
          >
            Start Action Loading
          </button>
          <button 
            onClick={() => hookResult.clearLoading('doc-1')}
            data-testid="clear-loading"
          >
            Clear Loading
          </button>
          <div data-testid="loading-state">
            {JSON.stringify(hookResult.loadingStates)}
          </div>
        </div>
      );
    };
  });

  it('should initialize with no loading states', () => {
    render(<TestComponent />);
    
    expect(hookResult.loadingStates).toEqual({
      isCheckingPermissions: false,
      isPerformingAction: false,
    });
  });

  it('should set permission loading state', async () => {
    render(<TestComponent />);
    
    fireEvent.click(screen.getByTestId('start-permission-loading'));
    
    await waitFor(() => {
      expect(hookResult.loadingStates.isCheckingPermissions).toBe(true);
      expect(hookResult.loadingStates.documentId).toBe('doc-1');
    });
  });

  it('should set action loading state', async () => {
    render(<TestComponent />);
    
    fireEvent.click(screen.getByTestId('start-action-loading'));
    
    await waitFor(() => {
      expect(hookResult.loadingStates.isPerformingAction).toBe(true);
      expect(hookResult.loadingStates.actionType).toBe('edit');
      expect(hookResult.loadingStates.documentId).toBe('doc-1');
    });
  });

  it('should clear loading states', async () => {
    render(<TestComponent />);
    
    // Set loading state first
    fireEvent.click(screen.getByTestId('start-permission-loading'));
    await waitFor(() => {
      expect(hookResult.loadingStates.isCheckingPermissions).toBe(true);
    });
    
    // Clear loading state
    fireEvent.click(screen.getByTestId('clear-loading'));
    await waitFor(() => {
      expect(hookResult.loadingStates.isCheckingPermissions).toBe(false);
      expect(hookResult.loadingStates.documentId).toBeUndefined();
    });
  });

  it('should detect if document is loading', async () => {
    render(<TestComponent />);
    
    expect(hookResult.isDocumentLoading('doc-1')).toBe(false);
    
    fireEvent.click(screen.getByTestId('start-permission-loading'));
    
    await waitFor(() => {
      expect(hookResult.isDocumentLoading('doc-1')).toBe(true);
      expect(hookResult.isDocumentLoading('doc-2')).toBe(false);
    });
  });
});

describe('useBulkPermissionLoading', () => {
  let TestComponent: React.FC;
  let hookResult: any;

  beforeEach(() => {
    TestComponent = () => {
      hookResult = useBulkPermissionLoading();
      return (
        <div>
          <button 
            onClick={() => hookResult.startBulkValidation(5)}
            data-testid="start-validation"
          >
            Start Validation
          </button>
          <button 
            onClick={() => hookResult.startBulkAction('delete', 5)}
            data-testid="start-action"
          >
            Start Action
          </button>
          <button 
            onClick={() => hookResult.updateProgress(3, ['doc-1'], ['doc-2'])}
            data-testid="update-progress"
          >
            Update Progress
          </button>
          <div data-testid="bulk-state">
            {JSON.stringify(hookResult.bulkLoadingState)}
          </div>
        </div>
      );
    };
  });

  it('should initialize with empty bulk state', () => {
    render(<TestComponent />);
    
    expect(hookResult.bulkLoadingState).toEqual({
      isValidatingPermissions: false,
      isPerformingBulkAction: false,
      totalDocuments: 0,
      processedDocuments: 0,
      failedDocuments: [],
      skippedDocuments: [],
    });
  });

  it('should start bulk validation', async () => {
    render(<TestComponent />);
    
    fireEvent.click(screen.getByTestId('start-validation'));
    
    await waitFor(() => {
      expect(hookResult.bulkLoadingState.isValidatingPermissions).toBe(true);
      expect(hookResult.bulkLoadingState.totalDocuments).toBe(5);
    });
  });

  it('should start bulk action', async () => {
    render(<TestComponent />);
    
    fireEvent.click(screen.getByTestId('start-action'));
    
    await waitFor(() => {
      expect(hookResult.bulkLoadingState.isPerformingBulkAction).toBe(true);
      expect(hookResult.bulkLoadingState.actionType).toBe('delete');
      expect(hookResult.bulkLoadingState.totalDocuments).toBe(5);
    });
  });

  it('should update progress with failed and skipped documents', async () => {
    render(<TestComponent />);
    
    fireEvent.click(screen.getByTestId('start-action'));
    fireEvent.click(screen.getByTestId('update-progress'));
    
    await waitFor(() => {
      expect(hookResult.bulkLoadingState.processedDocuments).toBe(3);
      expect(hookResult.bulkLoadingState.failedDocuments).toContain('doc-1');
      expect(hookResult.bulkLoadingState.skippedDocuments).toContain('doc-2');
    });
  });
});

describe('useDocumentOperationsWithLoading', () => {
  let TestComponent: React.FC;
  let mockHandlers: any;
  let hookResult: any;

  beforeEach(() => {
    mockHandlers = {
      onView: vi.fn().mockResolvedValue(undefined),
      onDownload: vi.fn().mockResolvedValue(undefined),
      onEditMetadata: vi.fn().mockResolvedValue(undefined),
      onUpdateFile: vi.fn().mockResolvedValue(undefined),
      onDelete: vi.fn().mockResolvedValue(undefined),
    };

    TestComponent = () => {
      hookResult = useDocumentOperationsWithLoading(mockHandlers);
      return (
        <div>
          <button 
            onClick={() => hookResult.wrappedHandlers.onView(mockDocument)}
            data-testid="view-document"
          >
            View Document
          </button>
          <button 
            onClick={() => hookResult.wrappedHandlers.onDelete(mockDocument)}
            data-testid="delete-document"
          >
            Delete Document
          </button>
          <div data-testid="loading-state">
            {JSON.stringify(hookResult.loadingStates)}
          </div>
        </div>
      );
    };
  });

  it('should wrap handlers with loading states', async () => {
    render(<TestComponent />);
    
    fireEvent.click(screen.getByTestId('view-document'));
    
    // Should set loading state immediately
    expect(hookResult.loadingStates.isPerformingAction).toBe(true);
    expect(hookResult.loadingStates.actionType).toBe('view');
    
    // Should call the original handler
    await waitFor(() => {
      expect(mockHandlers.onView).toHaveBeenCalledWith(mockDocument);
    });
    
    // Should clear loading state after completion
    await waitFor(() => {
      expect(hookResult.loadingStates.isPerformingAction).toBe(false);
    });
  });

  it('should handle errors and clear loading state', async () => {
    const error = new Error('Permission denied');
    mockHandlers.onDelete.mockRejectedValue(error);
    
    render(<TestComponent />);
    
    fireEvent.click(screen.getByTestId('delete-document'));
    
    // Wait a bit for the loading state to be set
    await waitFor(() => {
      expect(hookResult.loadingStates.isPerformingAction).toBe(true);
    });
    
    // Wait for the error to be handled and loading state to clear
    await waitFor(() => {
      expect(hookResult.loadingStates.isPerformingAction).toBe(false);
    });
  });
});

describe('PermissionLoadingIndicator', () => {
  it('should render loading state', () => {
    render(
      <PermissionLoadingIndicator isLoading={true} variant="inline">
        <button>Test Button</button>
      </PermissionLoadingIndicator>
    );
    
    expect(screen.getByText('Test Button')).toBeInTheDocument();
    // Should show loading spinner
    expect(document.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it('should render error state', () => {
    render(
      <PermissionLoadingIndicator 
        isLoading={false} 
        hasError={true} 
        errorMessage="Permission denied"
        variant="inline"
      >
        <button>Test Button</button>
      </PermissionLoadingIndicator>
    );
    
    expect(screen.getByText('Test Button')).toBeInTheDocument();
    // Should show error icon (AlertTriangle)
    expect(document.querySelector('svg')).toBeInTheDocument();
  });

  it('should render children normally when not loading and no error', () => {
    render(
      <PermissionLoadingIndicator isLoading={false} variant="inline">
        <button>Test Button</button>
      </PermissionLoadingIndicator>
    );
    
    expect(screen.getByText('Test Button')).toBeInTheDocument();
    expect(document.querySelector('.animate-spin')).not.toBeInTheDocument();
  });
});

describe('PermissionValidationStatus', () => {
  it('should show validating state', () => {
    render(<PermissionValidationStatus isValidating={true} />);
    
    expect(screen.getByText('Vérification des permissions...')).toBeInTheDocument();
    expect(document.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it('should show error state', () => {
    render(
      <PermissionValidationStatus 
        isValidating={false} 
        errorMessage="Access denied"
      />
    );
    
    expect(screen.getByText('Erreur de permission')).toBeInTheDocument();
  });

  it('should show restricted access', () => {
    render(
      <PermissionValidationStatus 
        isValidating={false} 
        hasPermission={false}
      />
    );
    
    expect(screen.getByText('Accès restreint')).toBeInTheDocument();
  });

  it('should show admin access', () => {
    render(
      <PermissionValidationStatus 
        isValidating={false} 
        hasPermission={true}
        isAdmin={true}
      />
    );
    
    expect(screen.getByText('Accès administrateur')).toBeInTheDocument();
  });
});

describe('BulkOperationProgress', () => {
  const mockBulkState = {
    isValidatingPermissions: false,
    isPerformingBulkAction: true,
    actionType: 'delete' as const,
    totalDocuments: 10,
    processedDocuments: 6,
    failedDocuments: ['doc-1', 'doc-2'],
    skippedDocuments: ['doc-3'],
  };

  it('should render progress information', () => {
    render(<BulkOperationProgress loadingState={mockBulkState} />);
    
    expect(screen.getByText('Suppression en cours...')).toBeInTheDocument();
    expect(screen.getByText('6 / 10')).toBeInTheDocument();
  });

  it('should show success, failed, and skipped badges', () => {
    render(<BulkOperationProgress loadingState={mockBulkState} />);
    
    // 6 processed - 2 failed = 4 successful
    expect(screen.getByText('4 réussis')).toBeInTheDocument();
    expect(screen.getByText('2 échoués')).toBeInTheDocument();
    expect(screen.getByText('1 ignoré')).toBeInTheDocument();
  });

  it('should not render when no operation is in progress', () => {
    const emptyState = {
      isValidatingPermissions: false,
      isPerformingBulkAction: false,
      actionType: undefined,
      totalDocuments: 0,
      processedDocuments: 0,
      failedDocuments: [],
      skippedDocuments: [],
    };

    const { container } = render(<BulkOperationProgress loadingState={emptyState} />);
    expect(container.firstChild).toBeNull();
  });

  it('should show validation state', () => {
    const validationState = {
      ...mockBulkState,
      isValidatingPermissions: true,
      isPerformingBulkAction: false,
    };

    render(<BulkOperationProgress loadingState={validationState} />);
    
    expect(screen.getByText('Validation des permissions en cours...')).toBeInTheDocument();
    expect(screen.getByText(/Vérification des permissions pour/)).toBeInTheDocument();
  });
});