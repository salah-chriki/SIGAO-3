/**
 * Tests for PermissionErrorHandler component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PermissionErrorHandler, usePermissionErrors, InlinePermissionError } from '@/components/shared/PermissionErrorHandler';
import { permissionErrorHandler } from '@/lib/api-middleware/permission-interceptor';
import type { OwnershipError } from '@/lib/error-handling';

// Mock the UI components
vi.mock('@/components/ui/alert', () => ({
  Alert: ({ children, variant, className }: any) => (
    <div data-testid="alert" data-variant={variant} className={className}>
      {children}
    </div>
  ),
  AlertDescription: ({ children, className }: any) => (
    <div data-testid="alert-description" className={className}>
      {children}
    </div>
  )
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, title, className, variant, size }: any) => (
    <button
      onClick={onClick}
      title={title}
      className={className}
      data-variant={variant}
      data-size={size}
    >
      {children}
    </button>
  )
}));

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  X: () => <span data-testid="x-icon">X</span>,
  AlertTriangle: () => <span data-testid="alert-triangle-icon">!</span>,
  Lock: () => <span data-testid="lock-icon">🔒</span>,
  Shield: () => <span data-testid="shield-icon">🛡️</span>,
  RefreshCw: () => <span data-testid="refresh-icon">↻</span>
}));

describe('PermissionErrorHandler', () => {
  beforeEach(() => {
    permissionErrorHandler.clearListeners();
  });

  afterEach(() => {
    permissionErrorHandler.clearListeners();
  });

  it('should render nothing when no errors', () => {
    const { container } = render(<PermissionErrorHandler />);
    expect(container.firstChild).toBeNull();
  });

  it('should display ownership error with correct icon and message', async () => {
    render(<PermissionErrorHandler />);

    const ownershipError: OwnershipError = {
      type: 'ownership',
      code: 'DOCUMENT_OWNERSHIP_REQUIRED',
      message: 'Ownership required',
      userMessage: 'Vous ne pouvez modifier que les documents que vous avez téléchargés.',
      documentName: 'test-document.pdf'
    };

    act(() => {
      permissionErrorHandler.handleError({ response: { status: 403 } }, 'doc-123', 'test-document.pdf');
    });

    await waitFor(() => {
      expect(screen.getByTestId('alert')).toBeInTheDocument();
      expect(screen.getByTestId('lock-icon')).toBeInTheDocument();
      expect(screen.getByText('Vous ne pouvez modifier que les documents que vous avez téléchargés.')).toBeInTheDocument();
      expect(screen.getByText('Document: test-document.pdf')).toBeInTheDocument();
    });
  });

  it('should display admin error with shield icon', async () => {
    render(<PermissionErrorHandler />);

    act(() => {
      permissionErrorHandler.handleError({
        response: {
          status: 403,
          data: {
            code: 'ADMIN_PRIVILEGES_REQUIRED',
            message: 'Admin required'
          }
        }
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('shield-icon')).toBeInTheDocument();
    });
  });

  it('should display authentication error with refresh icon', async () => {
    render(<PermissionErrorHandler />);

    act(() => {
      permissionErrorHandler.handleError({
        response: {
          status: 401,
          data: {
            code: 'TOKEN_EXPIRED',
            message: 'Token expired'
          }
        }
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('refresh-icon')).toBeInTheDocument();
    });
  });

  it('should allow dismissing individual errors', async () => {
    render(<PermissionErrorHandler />);

    act(() => {
      permissionErrorHandler.handleError({ response: { status: 403 } });
    });

    await waitFor(() => {
      expect(screen.getByTestId('alert')).toBeInTheDocument();
    });

    const dismissButton = screen.getByTitle('Fermer');
    fireEvent.click(dismissButton);

    await waitFor(() => {
      expect(screen.queryByTestId('alert')).not.toBeInTheDocument();
    });
  });

  it('should show clear all button for multiple errors', async () => {
    render(<PermissionErrorHandler />);

    // Add multiple errors
    act(() => {
      permissionErrorHandler.handleError({ response: { status: 403 } });
      permissionErrorHandler.handleError({ response: { status: 403 } });
    });

    await waitFor(() => {
      expect(screen.getByText(/Tout effacer \(2\)/)).toBeInTheDocument();
    });

    const clearAllButton = screen.getByText(/Tout effacer \(2\)/);
    fireEvent.click(clearAllButton);

    await waitFor(() => {
      expect(screen.queryByTestId('alert')).not.toBeInTheDocument();
    });
  });

  it('should respect maxErrors prop', async () => {
    render(<PermissionErrorHandler maxErrors={2} />);

    // Add 3 errors
    act(() => {
      permissionErrorHandler.handleError({ response: { status: 403 } });
      permissionErrorHandler.handleError({ response: { status: 403 } });
      permissionErrorHandler.handleError({ response: { status: 403 } });
    });

    await waitFor(() => {
      const alerts = screen.getAllByTestId('alert');
      expect(alerts).toHaveLength(2);
    });
  });

  it('should call onErrorDismissed callback', async () => {
    const onErrorDismissed = vi.fn();
    render(<PermissionErrorHandler onErrorDismissed={onErrorDismissed} />);

    act(() => {
      permissionErrorHandler.handleError({ response: { status: 403 } });
    });

    await waitFor(() => {
      expect(screen.getByTestId('alert')).toBeInTheDocument();
    });

    const dismissButton = screen.getByTitle('Fermer');
    fireEvent.click(dismissButton);

    await waitFor(() => {
      expect(onErrorDismissed).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'ownership',
          code: 'DOCUMENT_OWNERSHIP_REQUIRED'
        })
      );
    });
  });

  it('should call onRetry callback for retryable errors', async () => {
    const onRetry = vi.fn();
    render(<PermissionErrorHandler onRetry={onRetry} />);

    act(() => {
      permissionErrorHandler.handleError({
        response: {
          status: 401,
          data: {
            code: 'TOKEN_EXPIRED',
            message: 'Token expired'
          }
        }
      });
    });

    await waitFor(() => {
      expect(screen.getByTitle('Réessayer')).toBeInTheDocument();
    });

    const retryButton = screen.getByTitle('Réessayer');
    fireEvent.click(retryButton);

    expect(onRetry).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'authentication',
        code: 'TOKEN_EXPIRED'
      })
    );
  });

  it('should auto-dismiss errors after timeout', async () => {
    vi.useFakeTimers();
    
    render(<PermissionErrorHandler autoDismissTimeout={1000} />);

    act(() => {
      permissionErrorHandler.handleError({ response: { status: 403 } });
    });

    await waitFor(() => {
      expect(screen.getByTestId('alert')).toBeInTheDocument();
    });

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.queryByTestId('alert')).not.toBeInTheDocument();
    });

    vi.useRealTimers();
  });
});

describe('usePermissionErrors hook', () => {
  function TestComponent() {
    const { currentError, clearError, hasError } = usePermissionErrors();

    return (
      <div>
        <div data-testid="has-error">{hasError.toString()}</div>
        {currentError && (
          <div data-testid="current-error">{currentError.userMessage}</div>
        )}
        <button onClick={clearError} data-testid="clear-error">
          Clear
        </button>
      </div>
    );
  }

  beforeEach(() => {
    permissionErrorHandler.clearListeners();
  });

  it('should track current error state', async () => {
    render(<TestComponent />);

    expect(screen.getByTestId('has-error')).toHaveTextContent('false');

    act(() => {
      permissionErrorHandler.handleError({ response: { status: 403 } });
    });

    await waitFor(() => {
      expect(screen.getByTestId('has-error')).toHaveTextContent('true');
      expect(screen.getByTestId('current-error')).toHaveTextContent(
        'Vous ne pouvez modifier que les documents que vous avez téléchargés.'
      );
    });
  });

  it('should clear error when clearError is called', async () => {
    render(<TestComponent />);

    act(() => {
      permissionErrorHandler.handleError({ response: { status: 403 } });
    });

    await waitFor(() => {
      expect(screen.getByTestId('has-error')).toHaveTextContent('true');
    });

    fireEvent.click(screen.getByTestId('clear-error'));

    await waitFor(() => {
      expect(screen.getByTestId('has-error')).toHaveTextContent('false');
    });
  });
});

describe('InlinePermissionError', () => {
  it('should render nothing when no error', () => {
    const { container } = render(<InlinePermissionError error={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('should render error message when error provided', () => {
    const error: OwnershipError = {
      type: 'ownership',
      code: 'DOCUMENT_OWNERSHIP_REQUIRED',
      message: 'Ownership required',
      userMessage: 'Test error message'
    };

    render(<InlinePermissionError error={error} />);

    expect(screen.getByText('Test error message')).toBeInTheDocument();
    expect(screen.getByTestId('alert-triangle-icon')).toBeInTheDocument();
  });

  it('should call onDismiss when dismiss button clicked', () => {
    const onDismiss = vi.fn();
    const error: OwnershipError = {
      type: 'ownership',
      code: 'DOCUMENT_OWNERSHIP_REQUIRED',
      message: 'Ownership required',
      userMessage: 'Test error message'
    };

    render(<InlinePermissionError error={error} onDismiss={onDismiss} />);

    const dismissButton = screen.getByRole('button');
    fireEvent.click(dismissButton);

    expect(onDismiss).toHaveBeenCalled();
  });
});