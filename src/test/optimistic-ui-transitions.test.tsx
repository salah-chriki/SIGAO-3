/**
 * Tests for optimistic UI transitions and error recovery components
 */

import React, { useState } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  OptimisticTransition,
  OptimisticListTransition,
  ErrorRecoveryAlert,
  useErrorRecovery
} from '@/components/shared/document-management/optimistic-ui-transitions';

// Mock framer-motion to avoid animation issues in tests
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, className, ...props }: any) => (
      <div className={className} {...props}>
        {children}
      </div>
    )
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  CheckCircle: () => <div data-testid="check-circle-icon" />,
  XCircle: () => <div data-testid="x-circle-icon" />,
  Loader2: () => <div data-testid="loader-icon" />,
  AlertTriangle: () => <div data-testid="alert-triangle-icon" />,
  Undo2: () => <div data-testid="undo-icon" />
}));

describe('OptimisticTransition', () => {
  it('should render children normally when not optimistic', () => {
    render(
      <OptimisticTransition
        isOptimistic={false}
        isLoading={false}
        operation="update"
      >
        <div data-testid="child-content">Test Content</div>
      </OptimisticTransition>
    );

    expect(screen.getByTestId('child-content')).toBeInTheDocument();
    expect(screen.queryByTestId('check-circle-icon')).not.toBeInTheDocument();
  });

  it('should show optimistic badge when in optimistic state', () => {
    render(
      <OptimisticTransition
        isOptimistic={true}
        isLoading={false}
        operation="update"
      >
        <div data-testid="child-content">Test Content</div>
      </OptimisticTransition>
    );

    expect(screen.getByTestId('child-content')).toBeInTheDocument();
    expect(screen.getByTestId('check-circle-icon')).toBeInTheDocument();
    expect(screen.getByText('Optimiste')).toBeInTheDocument();
  });

  it('should show loading badge when loading', () => {
    render(
      <OptimisticTransition
        isOptimistic={true}
        isLoading={true}
        operation="delete"
      >
        <div data-testid="child-content">Test Content</div>
      </OptimisticTransition>
    );

    expect(screen.getByTestId('loader-icon')).toBeInTheDocument();
    expect(screen.getByText('En cours...')).toBeInTheDocument();
  });

  it('should show rollback effect when rolled back', () => {
    const onRollbackComplete = vi.fn();

    render(
      <OptimisticTransition
        isOptimistic={false}
        isLoading={false}
        wasRolledBack={true}
        operation="delete"
        onRollbackComplete={onRollbackComplete}
      >
        <div data-testid="child-content">Test Content</div>
      </OptimisticTransition>
    );

    // Should show rollback overlay
    expect(screen.getByTestId('undo-icon')).toBeInTheDocument();
    expect(screen.getByText('Annulé')).toBeInTheDocument();
  });

  it('should apply correct CSS classes based on state', () => {
    const { rerender } = render(
      <OptimisticTransition
        isOptimistic={false}
        isLoading={false}
        operation="update"
        className="custom-class"
      >
        <div>Content</div>
      </OptimisticTransition>
    );

    let container = screen.getByText('Content').parentElement;
    expect(container).toHaveClass('custom-class');
    expect(container).not.toHaveClass('ring-2');

    // Rerender with optimistic state
    rerender(
      <OptimisticTransition
        isOptimistic={true}
        isLoading={false}
        operation="update"
        className="custom-class"
      >
        <div>Content</div>
      </OptimisticTransition>
    );

    container = screen.getByText('Content').parentElement;
    expect(container).toHaveClass('ring-2', 'ring-opacity-50');
  });
});

describe('OptimisticListTransition', () => {
  const mockItems = [
    {
      id: 'item-1',
      name: 'Item 1',
      isOptimistic: false,
      isLoading: false
    },
    {
      id: 'item-2',
      name: 'Item 2',
      isOptimistic: true,
      isLoading: false,
      operation: 'delete' as const
    },
    {
      id: 'item-3',
      name: 'Item 3',
      isOptimistic: true,
      isLoading: true,
      operation: 'update' as const
    }
  ];

  it('should render all items with correct transitions', () => {
    const renderItem = (item: any) => (
      <div data-testid={`item-${item.id}`}>
        {item.name}
      </div>
    );

    render(
      <OptimisticListTransition
        items={mockItems}
        renderItem={renderItem}
        layout="list"
      />
    );

    expect(screen.getByTestId('item-item-1')).toBeInTheDocument();
    expect(screen.getByTestId('item-item-2')).toBeInTheDocument();
    expect(screen.getByTestId('item-item-3')).toBeInTheDocument();

    expect(screen.getByText('Item 1')).toBeInTheDocument();
    expect(screen.getByText('Item 2')).toBeInTheDocument();
    expect(screen.getByText('Item 3')).toBeInTheDocument();
  });

  it('should apply grid layout when specified', () => {
    const renderItem = (item: any) => <div>{item.name}</div>;

    const { container } = render(
      <OptimisticListTransition
        items={mockItems}
        renderItem={renderItem}
        layout="grid"
        className="custom-grid"
      />
    );

    const listContainer = container.firstChild as HTMLElement;
    expect(listContainer).toHaveClass('grid', 'custom-grid');
  });

  it('should handle empty items array', () => {
    const renderItem = (item: any) => <div>{item.name}</div>;

    render(
      <OptimisticListTransition
        items={[]}
        renderItem={renderItem}
      />
    );

    // Should render empty container without errors
    expect(screen.queryByText('Item')).not.toBeInTheDocument();
  });
});

describe('ErrorRecoveryAlert', () => {
  it('should not render when show is false', () => {
    render(
      <ErrorRecoveryAlert
        show={false}
        error={new Error('Test error')}
        operation="test operation"
      />
    );

    expect(screen.queryByText('Échec de l\'test operation')).not.toBeInTheDocument();
  });

  it('should render error message when shown', () => {
    const error = new Error('Something went wrong');

    render(
      <ErrorRecoveryAlert
        show={true}
        error={error}
        operation="document deletion"
      />
    );

    expect(screen.getByText('Échec de l\'document deletion')).toBeInTheDocument();
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByTestId('alert-triangle-icon')).toBeInTheDocument();
  });

  it('should show permission-specific message for 403 errors', () => {
    const permissionError = new Error('Forbidden');
    (permissionError as any).response = { status: 403 };

    render(
      <ErrorRecoveryAlert
        show={true}
        error={permissionError}
        operation="document update"
      />
    );

    expect(screen.getByText('Vous n\'avez pas les permissions nécessaires pour cette action.')).toBeInTheDocument();
  });

  it('should show retry button when canRetry is true and not permission error', () => {
    const onRetry = vi.fn();
    const error = new Error('Network error');

    render(
      <ErrorRecoveryAlert
        show={true}
        error={error}
        operation="upload"
        onRetry={onRetry}
        canRetry={true}
      />
    );

    const retryButton = screen.getByText('Réessayer');
    expect(retryButton).toBeInTheDocument();

    fireEvent.click(retryButton);
    expect(onRetry).toHaveBeenCalled();
  });

  it('should not show retry button for permission errors', () => {
    const onRetry = vi.fn();
    const permissionError = new Error('Forbidden');
    (permissionError as any).response = { status: 403 };

    render(
      <ErrorRecoveryAlert
        show={true}
        error={permissionError}
        operation="delete"
        onRetry={onRetry}
        canRetry={true}
      />
    );

    expect(screen.queryByText('Réessayer')).not.toBeInTheDocument();
  });

  it('should show dismiss button when onDismiss is provided', () => {
    const onDismiss = vi.fn();
    const error = new Error('Test error');

    render(
      <ErrorRecoveryAlert
        show={true}
        error={error}
        operation="test"
        onDismiss={onDismiss}
      />
    );

    const dismissButton = screen.getByText('Fermer');
    expect(dismissButton).toBeInTheDocument();

    fireEvent.click(dismissButton);
    expect(onDismiss).toHaveBeenCalled();
  });

  it('should not show retry button when canRetry is false', () => {
    const onRetry = vi.fn();
    const error = new Error('Network error');

    render(
      <ErrorRecoveryAlert
        show={true}
        error={error}
        operation="upload"
        onRetry={onRetry}
        canRetry={false}
      />
    );

    expect(screen.queryByText('Réessayer')).not.toBeInTheDocument();
  });
});

describe('useErrorRecovery', () => {
  function TestComponent() {
    const errorRecovery = useErrorRecovery();
    const [operationCount, setOperationCount] = useState(0);

    const performOperation = async () => {
      setOperationCount(prev => prev + 1);
      if (operationCount < 2) {
        throw new Error(`Operation failed (attempt ${operationCount + 1})`);
      }
      return 'success';
    };

    return (
      <div>
        <button
          onClick={() => errorRecovery.showError(new Error('Test error'))}
          data-testid="show-error-btn"
        >
          Show Error
        </button>
        
        <button
          onClick={errorRecovery.clearError}
          data-testid="clear-error-btn"
        >
          Clear Error
        </button>
        
        <button
          onClick={() => errorRecovery.retry(performOperation)}
          data-testid="retry-btn"
          disabled={!errorRecovery.canRetry}
        >
          Retry Operation
        </button>

        <div data-testid="error-message">
          {errorRecovery.error?.message || 'No error'}
        </div>
        
        <div data-testid="retry-count">
          Retries: {errorRecovery.retryCount}
        </div>
        
        <div data-testid="can-retry">
          Can retry: {errorRecovery.canRetry ? 'yes' : 'no'}
        </div>
        
        <div data-testid="operation-count">
          Operations: {operationCount}
        </div>
      </div>
    );
  }

  it('should manage error state correctly', () => {
    render(<TestComponent />);

    // Initial state
    expect(screen.getByTestId('error-message')).toHaveTextContent('No error');
    expect(screen.getByTestId('retry-count')).toHaveTextContent('Retries: 0');
    expect(screen.getByTestId('can-retry')).toHaveTextContent('Can retry: yes');

    // Show error
    fireEvent.click(screen.getByTestId('show-error-btn'));
    expect(screen.getByTestId('error-message')).toHaveTextContent('Test error');

    // Clear error
    fireEvent.click(screen.getByTestId('clear-error-btn'));
    expect(screen.getByTestId('error-message')).toHaveTextContent('No error');
    expect(screen.getByTestId('retry-count')).toHaveTextContent('Retries: 0');
  });

  it('should handle retry logic with max retries', async () => {
    render(<TestComponent />);

    // Initial state
    expect(screen.getByTestId('retry-count')).toHaveTextContent('Retries: 0');
    expect(screen.getByTestId('can-retry')).toHaveTextContent('Can retry: yes');

    // First retry (should fail and increment count)
    fireEvent.click(screen.getByTestId('retry-btn'));
    
    await waitFor(() => {
      expect(screen.getByTestId('retry-count')).toHaveTextContent('Retries: 1');
    });

    // Should still be able to retry
    expect(screen.getByTestId('can-retry')).toHaveTextContent('Can retry: yes');
  });

  it('should reset retry count when clearing error', () => {
    render(<TestComponent />);

    // Perform some retries
    fireEvent.click(screen.getByTestId('retry-btn'));
    fireEvent.click(screen.getByTestId('retry-btn'));

    expect(screen.getByTestId('retry-count')).toHaveTextContent('Retries: 2');

    // Clear error should reset retry count
    fireEvent.click(screen.getByTestId('clear-error-btn'));
    expect(screen.getByTestId('retry-count')).toHaveTextContent('Retries: 0');
    expect(screen.getByTestId('can-retry')).toHaveTextContent('Can retry: yes');
  });
});