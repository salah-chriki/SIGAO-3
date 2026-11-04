import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Document } from '@/lib/types';

vi.mock('@/components/shared/standalone-document-uploader', () => ({
  StandaloneDocumentUploader: ({ daoId, defaultCategory }: { daoId: string; defaultCategory?: string }) => (
    <div data-testid="uploader">{`${daoId} · ${defaultCategory}`}</div>
  ),
}));

import { DgApprovalCard } from '../components/sm-dao-actions/dg-approval-card';

const cps = [{ id: 'd1', name: 'CPS.pdf', category: 'CPS' }] as unknown as Document[];

describe('DgApprovalCard', () => {
  it('offers the upload of a missing DG agreement in place, filed as "Accord du DG"', () => {
    render(<DgApprovalCard documents={cps} onGoToDocuments={vi.fn()} daoId="p1" onDocumentAdded={vi.fn()} />);
    expect(screen.getByText('Accord du Directeur Général requis')).toBeInTheDocument();
    expect(screen.getByTestId('uploader')).toHaveTextContent('p1 · Accord du DG');
    expect(screen.queryByRole('button', { name: /Téléverser dans Documents/ })).not.toBeInTheDocument();
  });

  it('falls back to the Documents tab when it cannot upload', () => {
    render(<DgApprovalCard documents={cps} onGoToDocuments={vi.fn()} />);
    expect(screen.queryByTestId('uploader')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Téléverser dans Documents/ })).toBeInTheDocument();
  });

  it('shows no uploader once the agreement is there', () => {
    const withDg = [...cps, { id: 'd2', name: 'Accord.pdf', category: 'AccordDg' }] as unknown as Document[];
    render(<DgApprovalCard documents={withDg} onGoToDocuments={vi.fn()} daoId="p1" onDocumentAdded={vi.fn()} />);
    expect(screen.getByText('Accord du Directeur Général présent')).toBeInTheDocument();
    expect(screen.queryByTestId('uploader')).not.toBeInTheDocument();
  });
});
