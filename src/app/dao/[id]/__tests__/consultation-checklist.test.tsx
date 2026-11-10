import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Document } from '@/lib/types';

const downloadFile = vi.hoisted(() => vi.fn(async () => true));
vi.mock('@/lib/auth-utils', () => ({ downloadFile, createAuthHeaders: () => ({}) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

// pdf.js in jsdom (no canvas, no worker): a 1-page document whose drawing the test finishes by hand
let finishDrawing: () => void = () => undefined;
vi.mock('pdfjs-dist', () => {
  const page = {
    getViewport: ({ scale }: { scale: number }) => ({ width: 595 * scale, height: 842 * scale }),
    render: () => ({
      promise: new Promise<void>(resolve => {
        finishDrawing = resolve;
      }),
      cancel: () => undefined,
    }),
  };
  return {
    GlobalWorkerOptions: {},
    TextLayer: undefined,
    getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => page, destroy: async () => undefined }) }),
  };
});

import { useAuthStore } from '@/stores/auth-store';
import { ConsultationChecklist } from '../components/consultation-checklist';

const docs = [
  { id: 'd-cps', name: 'CPS.pdf', category: 'CPS', uploadedBy: 'u-sm', type: 'application/pdf' },
  { id: 'd-rc', name: 'RC.pdf', category: 'RC', type: 'application/pdf' },
  { id: 'd-dg', name: 'Accord DG.pdf', category: 'Accord du DG' },
] as unknown as Document[];

let download: () => Response;
beforeEach(() => {
  localStorage.clear();
  useAuthStore.setState({ user: { id: 'u-sm', role: 'SM' } as never });
  download = () => new Response(new Blob(['%PDF-1.4']), { status: 200 });
  // the server's reading records (dossier v2): what was POSTed is listed back
  const reads: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/download')) return download();
      if (init?.method === 'POST' && url.endsWith('/consultations')) {
        reads.push(decodeURIComponent(url.split('/')[3]));
        return new Response('{}', { status: 200 });
      }
      if (url.includes('/consultations')) return new Response(JSON.stringify({ data: reads.map(documentId => ({ documentId })) }), { status: 200 });
      return new Response('{}', { status: 404 });
    })
  );
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const row = (name: string) => screen.getByText(name, { selector: 'p' }).closest('li')!;

describe('ConsultationChecklist', () => {
  it('lists the documents the gate checks at this stage, and the categories nobody has uploaded', () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    expect(screen.getByText('0 sur 2 consulté. Requis avant de valider ou de retourner le DAO.')).toBeInTheDocument();
    expect(screen.getByText('CPS.pdf')).toBeInTheDocument();
    // Out of the stage’s categories, like the gate: the DG authorization belongs to publication
    expect(screen.queryByText('Accord DG.pdf')).not.toBeInTheDocument();
    expect(screen.getByText('Non déposé : Note de présentation, Avis de l’appel d’offre')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Consultez les documents restants pour continuer.');
  });

  it('gives each row its status (required, not read) and its two actions, preview first', () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    const rc = row('RC.pdf');
    expect(within(rc).getByText('Requis')).toBeInTheDocument();
    expect(within(rc).getByText('Non lu')).toBeInTheDocument();
    const buttons = within(rc).getAllByRole('button');
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual(['Aperçu : RC.pdf', 'Télécharger : RC.pdf']);
  });

  it("counts the user’s own uploads like the gate does: they still have to be opened", () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    expect(within(row('CPS.pdf')).getByText('Non lu')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aperçu : CPS.pdf' })).toBeInTheDocument();
  });

  it('previews a document; it counts as read once its first page is drawn, and Esc gives focus back to the row', async () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    const open = screen.getByRole('button', { name: 'Aperçu : RC.pdf' });
    await userEvent.click(open);
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('img', { name: 'Page 1 sur 1' });
    expect(within(row('RC.pdf')).getByText('Non lu')).toBeInTheDocument();
    finishDrawing();
    await waitFor(() => expect(within(row('RC.pdf')).getByText('Lu')).toBeInTheDocument());
    expect(screen.getByText(/1 sur 2 consulté\./)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(open).toHaveFocus();
  });

  it('a preview that fails says so, offers the download, and does not count as read', async () => {
    download = () => new Response('{}', { status: 500 });
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    await userEvent.click(screen.getByRole('button', { name: 'Aperçu : RC.pdf' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Le serveur n’a pas pu fournir le fichier.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Télécharger/ })).toBeInTheDocument();
    expect(within(row('RC.pdf')).getByText('Non lu')).toBeInTheDocument();
  });

  it('a format the page cannot show (.doc): says so and offers the download', async () => {
    const legacy = [{ id: 'd-note', name: 'Note.doc', category: 'RC', type: 'application/msword' }] as unknown as Document[];
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={legacy} />);
    await userEvent.click(screen.getByRole('button', { name: 'Aperçu : Note.doc' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Aperçu impossible pour le format/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Télécharger/ })).toBeInTheDocument();
  });

  it('downloads a document, records the consultation, and says when the action can go ahead', async () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger : CPS.pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger : RC.pdf' }));
    expect(downloadFile).toHaveBeenCalledWith('/api/documents/d-cps/download', 'CPS.pdf', expect.anything());
    await waitFor(() => expect(screen.getByText(/2 sur 2 consultés/)).toBeInTheDocument());
    expect(within(row('RC.pdf')).getByText('Lu')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Vous pouvez valider ou retourner le DAO.');
  });

  it('does not count a failed download as a consultation', async () => {
    downloadFile.mockResolvedValueOnce(false);
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={docs} />);
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger : RC.pdf' }));
    expect(screen.getByText(/0 sur 2 consulté\./)).toBeInTheDocument();
  });

  it('a document without a stored file can only be downloaded from its link', () => {
    const linkOnly = [{ name: 'Ancien.pdf', category: 'RC', url: '/uploads/ancien.pdf' }] as unknown as Document[];
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={linkOnly} />);
    expect(screen.getByRole('button', { name: 'Aperçu : Ancien.pdf' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Télécharger : Ancien.pdf' })).toBeEnabled();
  });

  it('says the documents could not be loaded instead of listing nothing', () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_SM" documents={[]} loadFailed />);
    expect(screen.getByText(/n’ont pas pu être chargés/)).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('for a view that does not enforce it (SB), recommends the documents without promising anything about the action', () => {
    render(<ConsultationChecklist projectId="p1" stage="VALIDATION_ESTIMATION_SB" documents={docs} gated={false} />);
    expect(screen.getByText('0 sur 2 consulté. Recommandé avant de vous prononcer.')).toBeInTheDocument();
    expect(within(row('RC.pdf')).getByText('Recommandé')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aperçu : RC.pdf' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders nothing at a stage without a consultation gate', () => {
    const { container } = render(<ConsultationChecklist projectId="p1" stage="AWARDING" documents={docs} />);
    expect(container).toBeEmptyDOMElement();
  });
});
