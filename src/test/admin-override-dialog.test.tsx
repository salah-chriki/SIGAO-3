import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminOverrideDialog, useAdminOverrideDialog } from '@/components/shared/document-management/admin-override-dialog';
import type { Document } from '@/lib/types';

// Mock document for testing
const mockDocument: Document = {
  id: 'doc-123',
  name: 'Test Document.pdf',
  category: 'Statuts',
  uploadedAt: '2024-01-15T10:30:00Z',
  uploadedBy: 'user-456',
  uploadedByUser: {
    id: 'user-456',
    name: 'John Doe',
    email: 'john.doe@example.com'
  },
  url: 'https://example.com/doc.pdf',
  size: 1024000,
  type: 'application/pdf'
};

const mockDocumentWithoutOwner: Document = {
  ...mockDocument,
  uploadedBy: undefined,
  uploadedByUser: undefined
};

describe('AdminOverrideDialog', () => {
  const defaultProps = {
    open: true,
    onOpenChange: vi.fn(),
    document: mockDocument,
    actionName: 'Suppression',
    onConfirm: vi.fn(),
    onCancel: vi.fn()
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render dialog with correct content', () => {
    render(<AdminOverrideDialog {...defaultProps} />);

    expect(screen.getByText('Action d\'Administrateur')).toBeInTheDocument();
    expect(screen.getByText(/Vous êtes sur le point d'effectuer une action d'administrateur/)).toBeInTheDocument();
    expect(screen.getByText('Test Document.pdf')).toBeInTheDocument();
    expect(screen.getByText('John Doe (john.doe@example.com)')).toBeInTheDocument();
    expect(screen.getByText('Suppression')).toBeInTheDocument();
  });

  it('should show unknown user when document has no owner', () => {
    render(
      <AdminOverrideDialog 
        {...defaultProps} 
        document={mockDocumentWithoutOwner}
      />
    );

    expect(screen.getByText('Utilisateur inconnu')).toBeInTheDocument();
  });

  it('should display action description when provided', () => {
    render(
      <AdminOverrideDialog 
        {...defaultProps} 
        actionDescription="Supprimer définitivement le document"
      />
    );

    expect(screen.getByText('Supprimer définitivement le document')).toBeInTheDocument();
  });

  it('should apply destructive styling for destructive actions', () => {
    render(
      <AdminOverrideDialog 
        {...defaultProps} 
        destructive={true}
      />
    );

    const confirmButton = screen.getByRole('button', { name: /Confirmer l'Action/ });
    expect(confirmButton).toHaveClass('bg-red-600');
  });

  it('should apply default styling for non-destructive actions', () => {
    render(
      <AdminOverrideDialog 
        {...defaultProps} 
        destructive={false}
      />
    );

    const confirmButton = screen.getByRole('button', { name: /Confirmer l'Action/ });
    expect(confirmButton).toHaveClass('bg-orange-600');
  });

  it('should call onConfirm and close dialog when confirm button is clicked', async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <AdminOverrideDialog 
        {...defaultProps} 
        onConfirm={onConfirm}
        onOpenChange={onOpenChange}
      />
    );

    const confirmButton = screen.getByRole('button', { name: /Confirmer l'Action/ });
    fireEvent.click(confirmButton);

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should call onCancel and close dialog when cancel button is clicked', async () => {
    const onCancel = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <AdminOverrideDialog 
        {...defaultProps} 
        onCancel={onCancel}
        onOpenChange={onOpenChange}
      />
    );

    const cancelButton = screen.getByRole('button', { name: /Annuler/ });
    fireEvent.click(cancelButton);

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should not render when open is false', () => {
    render(
      <AdminOverrideDialog 
        {...defaultProps} 
        open={false}
      />
    );

    expect(screen.queryByText('Action d\'Administrateur')).not.toBeInTheDocument();
  });

  it('should display admin shield icon', () => {
    render(<AdminOverrideDialog {...defaultProps} />);

    // Check for shield icon in the header and confirm button
    const shieldIcons = document.querySelectorAll('.lucide-shield');
    expect(shieldIcons.length).toBeGreaterThan(0);
  });

  it('should display warning icon in alert section', () => {
    render(<AdminOverrideDialog {...defaultProps} />);

    // The AlertTriangle icon should be present in the warning section
    expect(screen.getByText(/Cette action nécessite des privilèges d'administrateur/)).toBeInTheDocument();
  });
});

// Test component for useAdminOverrideDialog hook
function TestComponent() {
  const adminDialog = useAdminOverrideDialog();

  const handleShowDialog = () => {
    adminDialog.showDialog(
      mockDocument,
      'Test Action',
      () => console.log('Action confirmed'),
      {
        actionDescription: 'Test action description',
        destructive: true
      }
    );
  };

  return (
    <div>
      <button onClick={handleShowDialog}>Show Dialog</button>
      <button onClick={adminDialog.hideDialog}>Hide Dialog</button>
      <span data-testid="dialog-open">{adminDialog.isOpen ? 'open' : 'closed'}</span>
      <AdminOverrideDialog {...adminDialog.dialogProps} />
    </div>
  );
}

describe('useAdminOverrideDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should manage dialog state correctly', async () => {
    render(<TestComponent />);

    // Initially closed
    expect(screen.getByTestId('dialog-open')).toHaveTextContent('closed');

    // Show dialog
    fireEvent.click(screen.getByText('Show Dialog'));
    expect(screen.getByTestId('dialog-open')).toHaveTextContent('open');
    expect(screen.getByText('Action d\'Administrateur')).toBeInTheDocument();

    // Hide dialog
    fireEvent.click(screen.getByText('Hide Dialog'));
    await waitFor(() => {
      expect(screen.getByTestId('dialog-open')).toHaveTextContent('closed');
    });
  });

  it('should pass correct props to dialog', () => {
    render(<TestComponent />);

    fireEvent.click(screen.getByText('Show Dialog'));

    expect(screen.getByText('Test Document.pdf')).toBeInTheDocument();
    expect(screen.getByText('Test action description')).toBeInTheDocument();
    
    // Check destructive styling
    const confirmButton = screen.getByRole('button', { name: /Confirmer l'Action/ });
    expect(confirmButton).toHaveClass('bg-red-600');
  });

  it('should handle confirm action correctly', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    
    render(<TestComponent />);

    fireEvent.click(screen.getByText('Show Dialog'));
    
    const confirmButton = screen.getByRole('button', { name: /Confirmer l'Action/ });
    fireEvent.click(confirmButton);

    expect(consoleSpy).toHaveBeenCalledWith('Action confirmed');
    
    await waitFor(() => {
      expect(screen.getByTestId('dialog-open')).toHaveTextContent('closed');
    });

    consoleSpy.mockRestore();
  });
});