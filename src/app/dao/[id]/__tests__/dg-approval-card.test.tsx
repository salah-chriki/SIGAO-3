import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Document } from '@/lib/types';

const upload = vi.fn();
vi.mock('@/lib/standalone-document-upload-api', () => ({
  uploadDocumentToDao: (...args: unknown[]) => upload(...args),
}));

import { DgApprovalCard } from '../components/sm-dao-actions/dg-approval-card';

const cps = [{ id: 'd1', name: 'CPS.pdf', category: 'CPS' }] as unknown as Document[];
const pdf = () => new File(['%PDF'], 'Accord DG.pdf', { type: 'application/pdf' });
const region = () => screen.getByRole('region', { name: 'Accord du Directeur Général' });

describe('DgApprovalCard', () => {
  it('uploads a missing DG agreement as soon as it is picked, filed as "Accord du DG"', async () => {
    const added = vi.fn();
    upload.mockResolvedValueOnce({ document: { id: 'd2', name: 'Accord DG.pdf', category: 'AccordDg' } });
    const { container } = render(
      <DgApprovalCard documents={cps} onGoToDocuments={vi.fn()} daoId="p1" onDocumentAdded={added} />
    );
    expect(region()).toHaveTextContent('Requis');
    expect(screen.getByRole('button', { name: /Joindre l’accord du DG/ })).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();

    await userEvent.upload(container.querySelector('input[type=file]') as HTMLInputElement, pdf());
    await waitFor(() => expect(added).toHaveBeenCalledWith(expect.objectContaining({ id: 'd2', category: 'Accord du DG' })));
    expect(upload).toHaveBeenCalledWith(expect.objectContaining({ daoId: 'p1', category: 'Accord du DG' }), expect.any(Function));
  });

  it('offers a retry when the upload fails', async () => {
    upload.mockRejectedValueOnce(new Error('Serveur indisponible'));
    const { container } = render(
      <DgApprovalCard documents={cps} onGoToDocuments={vi.fn()} daoId="p1" onDocumentAdded={vi.fn()} />
    );
    await userEvent.upload(container.querySelector('input[type=file]') as HTMLInputElement, pdf());
    expect(await screen.findByText(/Échec : Serveur indisponible/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Réessayer/ })).toBeInTheDocument();
  });

  it('falls back to the Documents tab when it cannot upload', () => {
    render(<DgApprovalCard documents={cps} onGoToDocuments={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Joindre l’accord du DG/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Téléverser dans Documents/ })).toBeInTheDocument();
  });

  it('shows the joined agreement and no upload once it is there', () => {
    const withDg = [...cps, { id: 'd2', name: 'Accord.pdf', category: 'AccordDg' }] as unknown as Document[];
    render(<DgApprovalCard documents={withDg} onGoToDocuments={vi.fn()} daoId="p1" onDocumentAdded={vi.fn()} />);
    expect(region()).toHaveTextContent('Joint');
    expect(region()).toHaveTextContent('Accord.pdf');
    expect(screen.queryByRole('button', { name: /Joindre/ })).not.toBeInTheDocument();
  });
});
