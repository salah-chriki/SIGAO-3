import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Document } from '@/lib/types';

const downloadFile = vi.hoisted(() => vi.fn(async () => true));
vi.mock('@/lib/auth-utils', () => ({ downloadFile, createAuthHeaders: () => ({}) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

// pdf.js in jsdom (no canvas, no worker): a 1-page document whose drawing the test finishes by hand
let finishDrawing: (until: () => void) => Promise<void> = async () => undefined;
vi.mock('pdfjs-dist', () => {
  let drawing: (() => void) | null = null;
  // Finishes every drawing pdf.js is asked for until `until` passes. Under React 19 the page's drawing starts a moment
  // after its placeholder is on screen, and a re-render can cancel a drawing and start another.
  finishDrawing = until =>
    vi.waitFor(
      () => {
        drawing?.();
        drawing = null;
        until();
      },
      { timeout: 3000 }
    );
  const page = {
    getViewport: ({ scale }: { scale: number }) => ({ width: 595 * scale, height: 842 * scale }),
    render: () => ({
      promise: new Promise<void>(resolve => {
        drawing = resolve;
      }),
      cancel: () => undefined,
    }),
  };
  return {
    GlobalWorkerOptions: {},
    TextLayer: undefined,
    getDocument: () => ({
      promise: Promise.resolve({ numPages: 1, getPage: async () => page, destroy: async () => undefined }),
    }),
  };
});

import { useAuthStore } from '@/stores/auth-store';
import { ConsultationChecklist } from '../components/consultation-checklist';

/** worded like the SM's buttons */
const SM: [string, string] = ['transmettre le DAO au CE', 'le retourner au ST'];

const docs = [
  { id: 'd-cps', name: 'CPS.pdf', category: 'CPS', uploadedBy: 'u-sm', type: 'application/pdf' },
  { id: 'd-rc', name: 'RC.pdf', category: 'RC', type: 'application/pdf' },
  { id: 'd-dg', name: 'Accord DG.pdf', category: 'Accord du DG' },
] as unknown as Document[];

let download: () => Response;
/** documents the server already lists as read when the panel mounts */
let alreadyRead: string[] = [];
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
      if (url.includes('/consultations'))
        return new Response(JSON.stringify({ data: [...alreadyRead, ...reads].map(documentId => ({ documentId })) }), {
          status: 200,
        });
      return new Response('{}', { status: 404 });
    })
  );
});
afterEach(() => {
  alreadyRead = [];
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

/** Renders the panel once the user's reads are known: until then it only says it is checking. */
async function mount(ui: React.ReactElement) {
  const result = render(ui);
  await waitFor(() => expect(screen.queryByText('Vérification de vos lectures…')).not.toBeInTheDocument());
  return result;
}

const row = (name: string) => screen.getByText(name, { selector: 'p' }).closest('li')!;

describe('ConsultationChecklist', () => {
  it('lists the documents the gate checks at this stage, and the categories nobody has uploaded', async () => {
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={docs} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      '0 sur 2 consulté. Requis avant de transmettre le DAO au CE ou de le retourner au ST.'
    );
    expect(screen.getByText('CPS.pdf')).toBeInTheDocument();
    // Out of the stage’s categories, like the gate: the DG authorization belongs to publication
    expect(screen.queryByText('Accord DG.pdf')).not.toBeInTheDocument();
    // listed as rows like the others, by the piece's label; they don't block this gate, so neutral
    for (const label of ['Note de présentation', 'Avis de l’appel d’offres']) {
      const absent = screen.getByText(label).closest('li')!;
      expect(within(absent).getByText('Non déposé')).toBeInTheDocument();
      expect(within(absent).queryByRole('button')).not.toBeInTheDocument();
    }
  });

  it('gives each row its piece, its status (to read) and its two actions, preview first', async () => {
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={docs} />);
    const rc = row('RC.pdf');
    expect(within(rc).getByText('Règlement de consultation (RC)')).toBeInTheDocument();
    expect(within(rc).getByText('À lire')).toBeInTheDocument();
    const buttons = within(rc).getAllByRole('button');
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual(['Aperçu : RC.pdf', 'Télécharger : RC.pdf']);
  });

  it('counts the user’s own uploads like the gate does: they still have to be opened', async () => {
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={docs} />);
    expect(within(row('CPS.pdf')).getByText('À lire')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aperçu : CPS.pdf' })).toBeInTheDocument();
  });

  it('previews a document; it counts as read once its first page is drawn, and Esc gives focus back to the row', async () => {
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={docs} />);
    const open = screen.getByRole('button', { name: 'Aperçu : RC.pdf' });
    await userEvent.click(open);
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('img', { name: 'Page 1 sur 1' });
    expect(within(row('RC.pdf')).getByText('À lire')).toBeInTheDocument();
    await finishDrawing(() => expect(within(row('RC.pdf')).getByText('Lu')).toBeInTheDocument());
    expect(screen.getByText(/1 sur 2 consulté\./)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(open).toHaveFocus();
  });

  it('a preview that fails says so, offers the download, and does not count as read', async () => {
    download = () => new Response('{}', { status: 500 });
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={docs} />);
    await userEvent.click(screen.getByRole('button', { name: 'Aperçu : RC.pdf' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Le serveur n’a pas pu fournir le fichier.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Télécharger/ })).toBeInTheDocument();
    expect(within(row('RC.pdf')).getByText('À lire')).toBeInTheDocument();
  });

  it('a format the page cannot show (.doc): says so and offers the download', async () => {
    const legacy = [
      { id: 'd-note', name: 'Note.doc', category: 'RC', type: 'application/msword' },
    ] as unknown as Document[];
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={legacy} />);
    await userEvent.click(screen.getByRole('button', { name: 'Aperçu : Note.doc' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Aperçu impossible pour le format/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Télécharger/ })).toBeInTheDocument();
  });

  it('downloads a document, records the consultation, and says when the action can go ahead', async () => {
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={docs} />);
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger : CPS.pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger : RC.pdf' }));
    expect(downloadFile).toHaveBeenCalledWith('/api/documents/d-cps/download', 'CPS.pdf', expect.anything());
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Tout est lu. Vous pouvez transmettre le DAO au CE ou le retourner au ST.'
      )
    );
    // read here: the list stays open, nothing moves under the user
    expect(within(row('RC.pdf')).getByText('Lu')).toBeInTheDocument();
  });

  it('does not count a failed download as a consultation', async () => {
    downloadFile.mockResolvedValueOnce(false);
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={docs} />);
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger : RC.pdf' }));
    expect(screen.getByText(/0 sur 2 consulté\./)).toBeInTheDocument();
  });

  it('a document without a stored file can only be downloaded from its link', async () => {
    const linkOnly = [{ name: 'Ancien.pdf', category: 'RC', url: '/uploads/ancien.pdf' }] as unknown as Document[];
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={linkOnly} />);
    expect(screen.getByRole('button', { name: 'Aperçu : Ancien.pdf' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Télécharger : Ancien.pdf' })).toBeEnabled();
  });

  it('says the documents could not be loaded instead of listing nothing', async () => {
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={[]} loadFailed />);
    expect(screen.getByText(/n’ont pas pu être chargés/)).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('only the next document to read gets the primary preview button', async () => {
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={docs} />);
    const isPrimary = (name: string) =>
      !screen.getByRole('button', { name: `Aperçu : ${name}` }).className.includes('border-input');
    expect(isPrimary('CPS.pdf')).toBe(true);
    expect(isPrimary('RC.pdf')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger : CPS.pdf' }));
    await waitFor(() => expect(isPrimary('RC.pdf')).toBe(true));
    expect(isPrimary('CPS.pdf')).toBe(false);
  });

  it('names the decisions it unlocks (SB)', async () => {
    await mount(
      <ConsultationChecklist
        projectId="p1"
        stage="VALIDATION_ESTIMATION_SB"
        documents={docs}
        decisions={['valider l’estimation', 'émettre une réserve']}
      />
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      '0 sur 2 consulté. Requis avant de valider l’estimation ou d’émettre une réserve.'
    );
  });

  it('everything already read on arrival: says so and folds the list away, which can be reopened', async () => {
    alreadyRead = ['d-cps', 'd-rc'];
    await mount(<ConsultationChecklist projectId="p1" stage="EXAMEN_SM" decisions={SM} documents={docs} />);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Tout est lu. Vous pouvez transmettre le DAO au CE ou le retourner au ST.'
      )
    );
    expect(screen.queryByText('RC.pdf')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Revoir les documents (2)' }));
    expect(within(row('RC.pdf')).getByText('Lu')).toBeInTheDocument();
  });

  describe('with the reviews of the stage: reading is not enough, each piece needs a decision', () => {
    const piece = (documentId: string, state: 'pending' | 'approved' | 'rejected') => ({
      documentId,
      name: documentId,
      category: 'Cps',
      currentVersion: 1,
      reviewedHere: true,
      requiredHere: true,
      state,
      openFindings: 0,
    });
    const reviewsWith = (
      states: ['pending' | 'approved' | 'rejected', 'pending' | 'approved' | 'rejected'],
      missing = false
    ) =>
      ({
        stage: 'EXAMEN_SM',
        reviewStage: true,
        reviewerRole: 'SM',
        reviewsRequired: true,
        documents: [piece('d-cps', states[0]), piece('d-rc', states[1])],
        reviews: [],
        missing: missing ? [{ stage: 'EXAMEN_SM', response: null }] : [],
      }) as never;

    it('everything read but a piece still to decide: says so, never "Vous pouvez", and points to the documents', async () => {
      alreadyRead = ['d-cps', 'd-rc'];
      const onOpenDocuments = vi.fn();
      await mount(
        <ConsultationChecklist
          projectId="p1"
          stage="EXAMEN_SM"
          decisions={SM}
          documents={docs}
          reviews={reviewsWith(['approved', 'pending'])}
          userId="u-other"
          onOpenDocuments={onOpenDocuments}
        />
      );
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(/^Tout est lu\. Rendez une décision sur la pièce restante/)
      );
      expect(screen.getByRole('status')).not.toHaveTextContent('Vous pouvez');
      // still open: the user has something left to do
      expect(within(row('RC.pdf')).getByText('En attente d’examen')).toBeInTheDocument();
      expect(within(row('CPS.pdf')).getByText('Conforme')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: /Décider dans Documents du DAO/ }));
      expect(onOpenDocuments).toHaveBeenCalled();
    });

    it('a piece found non conforme: says the dossier goes back, like the button', async () => {
      alreadyRead = ['d-cps', 'd-rc'];
      await mount(
        <ConsultationChecklist
          projectId="p1"
          stage="EXAMEN_SM"
          decisions={SM}
          documents={docs}
          reviews={reviewsWith(['approved', 'rejected'])}
        />
      );
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          'Tout est lu. Une pièce est non conforme : renvoyez le dossier pour correction.'
        )
      );
    });

    it('all read and decided conforme: only the forward decision is open (returning needs a finding)', async () => {
      alreadyRead = ['d-cps', 'd-rc'];
      await mount(
        <ConsultationChecklist
          projectId="p1"
          stage="EXAMEN_SM"
          decisions={SM}
          documents={docs}
          reviews={reviewsWith(['approved', 'approved'])}
        />
      );
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          'Tout est lu et décidé. Vous pouvez transmettre le DAO au CE.'
        )
      );
    });

    it('a missing piece declared: both decisions are open', async () => {
      alreadyRead = ['d-cps', 'd-rc'];
      await mount(
        <ConsultationChecklist
          projectId="p1"
          stage="EXAMEN_SM"
          decisions={SM}
          documents={docs}
          reviews={reviewsWith(['approved', 'approved'], true)}
        />
      );
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          'Tout est lu et décidé. Vous pouvez transmettre le DAO au CE ou le retourner au ST.'
        )
      );
    });
  });

  it('renders nothing at a stage without a consultation gate', async () => {
    const { container } = await mount(
      <ConsultationChecklist projectId="p1" stage="AWARDING" decisions={SM} documents={docs} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
