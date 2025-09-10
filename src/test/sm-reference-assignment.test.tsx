import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationActions } from '@/app/dao/[id]/components/sm-dao-actions/validation-actions';
import { PROJECT_STAGES } from '@/lib/organization';
import type { Project } from '@/lib/types';

// Mock the necessary components and hooks
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, className, variant, ...props }: any) => (
    <button onClick={onClick} disabled={disabled} className={className} data-variant={variant} {...props}>
      {children}
    </button>
  )
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: any) => <div>{children}</div>,
  DialogContent: ({ children }: any) => <div>{children}</div>,
  DialogDescription: ({ children }: any) => <div>{children}</div>,
  DialogFooter: ({ children }: any) => <div>{children}</div>,
  DialogHeader: ({ children }: any) => <div>{children}</div>,
  DialogTitle: ({ children }: any) => <div>{children}</div>,
  DialogTrigger: ({ children }: any) => <div>{children}</div>,
  DialogClose: ({ children }: any) => <div>{children}</div>
}));

vi.mock('@/components/ui/label', () => ({
  Label: ({ children, htmlFor }: any) => <label htmlFor={htmlFor}>{children}</label>
}));

vi.mock('@/components/ui/textarea', () => ({
  Textarea: ({ value, onChange, placeholder, id }: any) => (
    <textarea id={id} value={value} onChange={onChange} placeholder={placeholder} />
  )
}));

vi.mock('@/components/ui/input', () => ({
  Input: ({ value, onChange, placeholder, id }: any) => (
    <input id={id} value={value} onChange={onChange} placeholder={placeholder} />
  )
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }: any) => <div>{children}</div>,
  PopoverContent: ({ children }: any) => <div>{children}</div>,
  PopoverTrigger: ({ children }: any) => <div>{children}</div>
}));

vi.mock('@/components/ui/calendar', () => ({
  Calendar: ({ selected, onSelect }: any) => (
    <div>
      Calendar Component
      <button onClick={() => onSelect && onSelect(new Date())}>Select Date</button>
    </div>
  )
}));

vi.mock('date-fns', () => ({
  format: (date: Date) => date.toISOString().split('T')[0]
}));

vi.mock('date-fns/locale', () => ({
  fr: {}
}));

vi.mock('@/lib/utils', () => ({
  cn: (...classes: string[]) => classes.filter(Boolean).join(' ')
}));

// Mock project data
const mockProject: Project = {
  id: 'test-project',
  name: 'Test Project',
  projectMasterId: 'pm-1',
  initiatorId: 'user-st',
  initiatorName: 'ST User',
  divisionId: 'div-1',
  directionId: 'dir-1',
  stage: PROJECT_STAGES.VALIDATION_SM,
  dao: {
    title: 'Test DAO',
    description: 'Test description',
    estimatedBudget: 100000,
    documents: [],
    expectedLaunchDate: new Date()
    // No reference initially
  },
  history: [],
  createdAt: new Date(),
  updatedAt: new Date()
};

describe('SM Validation Actions with Manual Reference Assignment', () => {
  const mockHandleSendToCE = vi.fn();
  const mockHandleReturnToST = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render validation actions with reference input fields', () => {
    render(
      <ValidationActions
        project={mockProject}
        handleSendToCE={mockHandleSendToCE}
        handleReturnToST={mockHandleReturnToST}
      />
    );

    // Check that validation actions are rendered
    expect(screen.getByText('Transmettre à la CE pour Validation')).toBeInTheDocument();
    expect(screen.getByText('Retourner au ST pour Corrections')).toBeInTheDocument();
  });

  it('should call handleSendToCE with manual reference when provided', async () => {
    render(
      <ValidationActions
        project={mockProject}
        handleSendToCE={mockHandleSendToCE}
        handleReturnToST={mockHandleReturnToST}
      />
    );

    // Click transmit to CE button
    const transmitButton = screen.getByText('Transmettre à la CE pour Validation');
    fireEvent.click(transmitButton);

    // Fill in reference
    const referenceInput = screen.getByLabelText('Référence du DAO (optionnel)');
    fireEvent.change(referenceInput, { target: { value: 'DAO-MANUAL-REF-2025' } });

    // Click date selector
    const dateButton = screen.getByText('Choisir une date');
    fireEvent.click(dateButton);

    // Select a date
    const selectDateButton = screen.getByText('Select Date');
    fireEvent.click(selectDateButton);

    // Click confirm and transmit button
    const confirmButton = screen.getByText('Confirmer et Transmettre');
    fireEvent.click(confirmButton);

    // Wait for the function to be called
    await waitFor(() => {
      expect(mockHandleSendToCE).toHaveBeenCalledWith(expect.any(Date), 'DAO-MANUAL-REF-2025');
    });
  });

  it('should call handleSendToCE with undefined reference when field is empty', async () => {
    render(
      <ValidationActions
        project={mockProject}
        handleSendToCE={mockHandleSendToCE}
        handleReturnToST={mockHandleReturnToST}
      />
    );

    // Click transmit to CE button
    const transmitButton = screen.getByText('Transmettre à la CE pour Validation');
    fireEvent.click(transmitButton);

    // Leave reference field empty (default)

    // Click date selector
    const dateButton = screen.getByText('Choisir une date');
    fireEvent.click(dateButton);

    // Select a date
    const selectDateButton = screen.getByText('Select Date');
    fireEvent.click(selectDateButton);

    // Click confirm and transmit button
    const confirmButton = screen.getByText('Confirmer et Transmettre');
    fireEvent.click(confirmButton);

    // Wait for the function to be called
    await waitFor(() => {
      expect(mockHandleSendToCE).toHaveBeenCalledWith(expect.any(Date), undefined);
    });
  });

  it('should call handleReturnToST with manual reference when provided', async () => {
    render(
      <ValidationActions
        project={mockProject}
        handleSendToCE={mockHandleSendToCE}
        handleReturnToST={mockHandleReturnToST}
      />
    );

    // Click return to ST button
    const returnButton = screen.getByText('Retourner au ST pour Corrections');
    fireEvent.click(returnButton);

    // Fill in comments
    const commentsInput = screen.getByLabelText('Commentaires');
    fireEvent.change(commentsInput, { target: { value: 'Some comments for corrections' } });

    // Fill in reference
    const referenceInput = screen.getByLabelText('Référence du DAO (optionnel)');
    fireEvent.change(referenceInput, { target: { value: 'DAO-MANUAL-REF-2025' } });

    // Click date selector
    const dateButton = screen.getByText('Choisir une date');
    fireEvent.click(dateButton);

    // Select a date
    const selectDateButton = screen.getByText('Select Date');
    fireEvent.click(selectDateButton);

    // Click confirm return button
    const confirmButton = screen.getByText('Confirmer le Retour');
    fireEvent.click(confirmButton);

    // Wait for the function to be called
    await waitFor(() => {
      expect(mockHandleReturnToST).toHaveBeenCalledWith(
        expect.any(Date), 
        'Some comments for corrections',
        'DAO-MANUAL-REF-2025'
      );
    });
  });
});