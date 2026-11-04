import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Document } from '@/lib/types';

const downloadFile = vi.hoisted(() => vi.fn(async () => true));
vi.mock('@/lib/auth-utils', () => ({ downloadFile }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { useAuthStore } from '@/stores/auth-store';
import { ConsultationChecklist } from '../components/consultation-checklist';

const docs = [
  { id: 'd-cps', name: 'CPS.pdf', category: 'CPS', uploadedBy: 'u-sm' },
  { id: 'd-rc', name: 'RC.pdf', category: 'RC' },
  { id: 'd-dg', name: 'Accord DG.pdf', category: 'Accord du DG' },
] as unknown as Document[];

beforeEach(() => {
  localStorage.clear();
  useAuthStore.setState({ user: { id: 'u-sm', role: 'SM' } as never });
});
afterEach(() => vi.clearAllMocks());

describe('ConsultationChecklist', () => {
  it('lists the documents the gate checks at this stage, and the categories nobody has uploaded', () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    expect(screen.getByText('0 sur 2 consulté. Requis avant de valider ou de retourner le DAO.')).toBeInTheDocument();
    expect(screen.getByText('CPS.pdf')).toBeInTheDocument();
    // Out of the stage's categories, like the gate: the DG authorization belongs to publication
    expect(screen.queryByText('Accord DG.pdf')).not.toBeInTheDocument();
    expect(screen.getByText('Non déposé : Note de présentation, Avis de l’appel d’offre')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Consultez les documents restants pour continuer.');
  });

  it("counts the user's own uploads like the gate does: they still have to be opened", () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    expect(screen.getByRole('button', { name: 'Consulter : CPS.pdf' })).toBeInTheDocument();
  });

  it('downloads a document, records the consultation, and says when the action can go ahead', async () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    await userEvent.click(screen.getByRole('button', { name: 'Consulter : CPS.pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Consulter : RC.pdf' }));
    expect(downloadFile).toHaveBeenCalledWith('/api/documents/d-cps/download', 'CPS.pdf', expect.anything());
    await waitFor(() => expect(screen.getByText(/2 sur 2 consultés/)).toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('Vous pouvez valider ou retourner le DAO.');
  });

  it('does not count a failed download as a consultation', async () => {
    downloadFile.mockResolvedValueOnce(false);
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    await userEvent.click(screen.getByRole('button', { name: 'Consulter : RC.pdf' }));
    expect(screen.getByText(/0 sur 2 consulté\./)).toBeInTheDocument();
  });

  it('says the documents could not be loaded instead of listing nothing', () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={[]} loadFailed />);
    expect(screen.getByText(/n’ont pas pu être chargés/)).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('for a view that does not enforce it (SB), recommends the documents without promising anything about the action', () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_ESTIMATION_SB" documents={docs} gated={false} />);
    expect(screen.getByText('0 sur 2 consulté. Recommandé avant de vous prononcer.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Consulter : RC.pdf' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders nothing at a stage without a consultation gate', () => {
    const { container } = render(<ConsultationChecklist projectId="p1" stage="AWARDING" documents={docs} />);
    expect(container).toBeEmptyDOMElement();
  });
});
