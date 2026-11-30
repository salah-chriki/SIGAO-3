import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { guessCategory, requiredToSubmit } from '@/lib/document-categories';
import { getRequiredDocumentsForStage } from '@/lib/required-documents-config';
import { fileProblem, formatSize, kindOf, canPreview } from '../file-kinds';
import { describeEvent } from '../history-dialog';
import { columnName, formatNumber, sanitizeRenderedDocument } from '../office-preview';
import { fetchFile } from '../preview-shared';

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'p1' }) }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

// pdf.js in jsdom (no canvas, no worker): a 2-page document whose drawing the test finishes by hand
let finishDrawing: (until: () => void) => Promise<void> = async () => undefined;
vi.mock('pdfjs-dist', () => {
  // each render waits for the test: no drawing finished by one test leaks into the next
  let pending: (() => void)[] = [];
  // Finishes every drawing pdf.js is asked for until `until` passes. Under React 19 a page's drawing starts a moment
  // after its placeholder is on screen, and a re-render (the page's measured width) can cancel a drawing and start
  // another: finishing only what was pending at one instant left the replacement waiting forever.
  finishDrawing = until =>
    vi.waitFor(
      () => {
        pending.forEach(resolve => resolve());
        pending = [];
        until();
      },
      { timeout: 3000 }
    );
  const page = {
    rotate: 0,
    cleanup: () => undefined,
    getViewport: ({ scale }: { scale: number }) => ({ width: 595 * scale, height: 842 * scale }),
    render: () => ({ promise: new Promise<void>(resolve => pending.push(resolve)), cancel: () => undefined }),
  };
  return {
    GlobalWorkerOptions: {},
    TextLayer: undefined,
    getDocument: () => ({
      promise: pdfOpenError
        ? Promise.reject(pdfOpenError)
        : Promise.resolve({ numPages: 2, getPage: async () => page, destroy: async () => undefined }),
    }),
  };
});
let pdfOpenError: Error | null = null;

import { DocumentsSection, splitName } from '../documents-section';

const doc = (id: string, name: string, category: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  url: `/uploads/${name}`,
  size: 2048,
  category,
  type: name.endsWith('.xlsx')
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'application/pdf',
  uploadedBy: 'st',
  uploaderName: 'K. Alaoui',
  uploaderActive: true,
  fileVersion: 1,
  updatedAt: '2026-10-28T10:12:00Z',
  ...extra,
});

let documents: unknown[] = [];
let failReads = false;
let downloadStatus = 200;
const patches: unknown[] = [];
let reads: string[] = [];
const posted: string[] = [];
let events: unknown[] | null = null;
let listRequests = 0;
/** The dossier's reviews as GET /api/documents/dao/{id}/reviews answers (null: 404, no reviews shown). */
let reviews: unknown = null;
const decisions: unknown[] = [];
const answers: unknown[] = [];

function mockApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/consultations?mine=current'))
        return new Response(JSON.stringify({ data: reads.map(documentId => ({ documentId })) }), { status: 200 });
      if (url.endsWith('/consultations') && init?.method === 'POST') {
        if (failReads) return new Response('{}', { status: 500 });
        const id = url.split('/')[3];
        posted.push(id);
        reads.push(id);
        return new Response(JSON.stringify({ data: {} }), { status: 200 });
      }
      if (url.endsWith('/reviews') && (!init?.method || init.method === 'GET'))
        return reviews
          ? new Response(JSON.stringify({ data: reviews }), { status: 200 })
          : new Response('{}', { status: 404 });
      if (url.endsWith('/reviews') && init?.method === 'POST') {
        decisions.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ data: {} }), { status: 201 });
      }
      if (url.includes('/findings/') && init?.method === 'POST') {
        answers.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ data: {} }), { status: 200 });
      }
      if (url.endsWith('/versions')) return new Response('{}', { status: 404 });
      if (url.startsWith('/api/documents/dao/')) {
        listRequests += 1;
        return new Response(JSON.stringify({ data: documents }), { status: 200 });
      }
      if (url.endsWith('/history'))
        return events
          ? new Response(JSON.stringify({ data: events }), { status: 200 })
          : new Response('{}', { status: 500 });
      if (init?.method === 'PATCH') {
        patches.push(JSON.parse(String(init.body)));
        return new Response('{}', { status: 200 });
      }
      if (url.includes('/download'))
        return downloadStatus === 200
          ? new Response(new Blob(['%PDF']), { status: 200 })
          : new Response('{}', { status: downloadStatus });
      return new Response('{}', { status: 404 });
    })
  );
}

const project = (stage: string) => ({ id: 'p1', dao: { stage } });
const user = (id: string, role: string) =>
  ({ id, role, fullName: role, email: '', password: '', isActive: true }) as never;

beforeEach(() => {
  window.__SIGAO_FLAGS__ = { DAO_DOCUMENTS_V2: true };
  documents = [];
  reads = [];
  posted.length = 0;
  patches.length = 0;
  events = null;
  listRequests = 0;
  reviews = null;
  decisions.length = 0;
  answers.length = 0;
  failReads = false;
  downloadStatus = 200;
  pdfOpenError = null;
  toast.mockClear();
  mockApi();
});
afterEach(() => {
  delete window.__SIGAO_FLAGS__;
  vi.unstubAllGlobals();
});

describe('dossier pieces', () => {
  it('guesses the piece from whole words, not substrings', () => {
    expect(guessCategory('marche.pdf')).toBe('Marché'); // was RC ("ma-rc-he")
    expect(guessCategory('Dossier_AO.pdf')).toBe('Autre'); // was OS ("d-os-sier")
    expect(guessCategory('Proposition_financiere.xlsx')).toBe('Autre');
    expect(guessCategory('Accord DG.pdf')).toBe('Accord du DG');
    expect(guessCategory('CPS_AO_12-2026.docx')).toBe('CPS');
    expect(guessCategory('Règlement de consultation.docx')).toBe('RC');
    expect(guessCategory('Note_de_presentation.doc')).toBe('Note de présentation');
    expect(guessCategory('Avis_AO.pdf')).toBe('Avis de l’appel d’offre');
  });

  it('requires the note at submission when v2 is on, and keeps the old list when off', () => {
    expect(requiredToSubmit('ELABORATION')).toEqual(['Avis de l’appel d’offre', 'RC', 'CPS', 'Note de présentation']);
    expect(getRequiredDocumentsForStage('ELABORATION')).toContain('Note de présentation');
    window.__SIGAO_FLAGS__ = { DAO_DOCUMENTS_V2: false };
    expect(getRequiredDocumentsForStage('ELABORATION')).toEqual(['CPS', 'RC', 'Avis de l’appel d’offre']);
  });

  it('knows which formats can be shown in the page', () => {
    expect(kindOf('a.docx')).toBe('word');
    expect(kindOf('b.xlsx')).toBe('excel');
    expect(canPreview(kindOf('c.doc'))).toBe(false);
    expect(canPreview(kindOf('d.xls'))).toBe(false);
    expect(formatSize(2.1 * 1024 * 1024)).toBe('2,1 Mo');
  });
});

describe('DocumentsSection', () => {
  it('shows the ST what is missing, each empty piece as its own add button', async () => {
    documents = [doc('c1', 'CPS.docx', 'Cps'), doc('a1', 'Avis.docx', 'AvisDeLAppelDOffre')];
    render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);

    // no count line: the slots' badges say it
    expect(await screen.findAllByText('Manquant')).toHaveLength(2);
    expect(screen.queryByText(/pièces requises ·/)).not.toBeInTheDocument();
    expect(screen.getByText(/Manque : Règlement de consultation \(RC\), Note de présentation/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ajouter le RC/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ajouter la note/ })).toBeInTheDocument();
    expect(screen.getAllByText('Manquant')).toHaveLength(2);
    // own files can be managed
    expect(screen.getByRole('button', { name: 'Autres actions : CPS.docx' })).toBeInTheDocument();
  });

  it('never calls anything missing while the list is loading or failed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 500 }))
    );
    render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    expect(await screen.findByText('Impossible de charger les documents.')).toBeInTheDocument();
    expect(screen.queryByText('Manquant')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Réessayer/ })).toBeInTheDocument();
  });

  it('lets the CE read each required piece; the read is recorded on the server once shown', async () => {
    documents = [
      doc('a1', 'Avis.pdf', 'AvisDeLAppelDOffre'),
      doc('r1', 'RC.pdf', 'Rc'),
      doc('c1', 'CPS.pdf', 'Cps'),
      doc('n1', 'Note.doc', 'NoteDePresentation', { type: 'application/msword' }),
      doc('o1', 'Bordereau.xlsx', 'Autre'),
    ];
    reads = ['a1'];
    render(<DocumentsSection project={project('VALIDATION_CE')} user={user('ce', 'CE')} canEdit={false} />);

    expect(await screen.findByText('1 sur 4 documents lus')).toBeInTheDocument();
    // the optional bordereau never needs reading
    expect(screen.queryByRole('button', { name: 'Lire Bordereau.xlsx' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aperçu : Bordereau.xlsx' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Lire RC.pdf' }));
    const dialog = await screen.findByRole('dialog');
    // pdf.js is mocked: the read is recorded only once its first page has been drawn
    await within(dialog).findByRole('img', { name: 'Page 1 sur 2' });
    expect(posted).toEqual([]);
    await finishDrawing(() => expect(posted).toEqual(['r1']));
    await waitFor(() => expect(screen.getByText('2 sur 4 documents lus')).toBeInTheDocument());
  });

  it('counts an old .doc as read only once it is downloaded', async () => {
    documents = [doc('n1', 'Note.doc', 'NoteDePresentation', { type: 'application/msword' })];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
    render(<DocumentsSection project={project('EXAMEN_SM')} user={user('sm', 'SM')} canEdit />);

    await userEvent.click(await screen.findByRole('button', { name: 'Lire Note.doc' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Aperçu impossible pour le format Word 97-2003/)).toBeInTheDocument();
    expect(posted).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: /Télécharger/ }));
    await waitFor(() => expect(posted).toEqual(['n1']));
  });

  it('read-only: same layout, no actions, and says who can act', async () => {
    documents = [doc('c1', 'CPS.docx', 'Cps')];
    render(<DocumentsSection project={project('VALIDATION_CE')} user={user('st', 'ST')} canEdit={false} />);
    expect(await screen.findByText(/seul le CE peut modifier les documents/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Autres actions/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ajouter/ })).not.toBeInTheDocument();
  });

  it('lets the SM fix a file whose uploader is inactive, and only that one', async () => {
    documents = [
      doc('r1', 'RC.pdf', 'Rc', { uploadedBy: 'gone', uploaderName: 'Y. Tazi', uploaderActive: false }),
      doc('c1', 'CPS.pdf', 'Cps'),
    ];
    reads = ['r1', 'c1'];
    render(<DocumentsSection project={project('READY_FOR_PUBLICATION')} user={user('sm', 'SM')} canEdit />);
    expect(await screen.findByRole('button', { name: 'Autres actions : RC.pdf' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Autres actions : CPS.pdf' })).not.toBeInTheDocument();
    expect(screen.getByText('(compte désactivé)', { exact: false })).toBeInTheDocument();
  });
});

describe('DocumentsSection: finding and fixing the right file', () => {
  it('splits the extension off the name', () => {
    expect(splitName('CPS final.docx')).toEqual({ base: 'CPS final', ext: '.docx' });
    expect(splitName('CPS v1.2.pdf')).toEqual({ base: 'CPS v1.2', ext: '.pdf' });
    expect(splitName('Sans extension')).toEqual({ base: 'Sans extension', ext: '' });
  });

  it('renames without touching the extension, and sends only what changed', async () => {
    documents = [doc('c1', 'CPS.docx', 'Cps')];
    render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    await userEvent.click(await screen.findByRole('button', { name: 'Autres actions : CPS.docx' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Renommer/ }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText(/^Nom du fichier/);
    expect(input).toHaveValue('CPS');
    expect(within(dialog).getByText('.docx')).toBeInTheDocument();

    await userEvent.clear(input);
    await userEvent.type(input, 'CPS/final');
    expect(within(dialog).getByText(/ne peut pas contenir/)).toBeInTheDocument();
    // the button stays usable (the app's form rule) but sends nothing while the name is invalid
    await userEvent.click(within(dialog).getByRole('button', { name: /Enregistrer/ }));
    expect(patches).toEqual([]);
    expect(input).toHaveAttribute('aria-invalid', 'true');

    await userEvent.clear(input);
    await userEvent.type(input, 'CPS final');
    await userEvent.click(within(dialog).getByRole('button', { name: /Enregistrer/ }));
    await waitFor(() => expect(patches).toEqual([{ name: 'CPS final.docx' }]));
    expect(await screen.findByText('CPS final.docx')).toBeInTheDocument();
  });

  it('shows which version of a replaced file is current', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps', { fileVersion: 3 })];
    render(<DocumentsSection project={project('EXAMEN_SM')} user={user('sm', 'SM')} canEdit />);
    expect(await screen.findByText('Version 3')).toBeInTheDocument();
    expect(screen.getByText('Nouvelle version du fichier : à lire.')).toBeInTheDocument();
  });

  it('gives the editor an empty slot for the piece their stage expects', async () => {
    render(<DocumentsSection project={project('CONTRACTING')} user={user('sm', 'SM')} canEdit />);
    expect(await screen.findByText('Attendu à cette étape')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ajouter le marché/ })).toBeInTheDocument();
    // not at another stage, and never to a reader
    cleanup();
    render(<DocumentsSection project={project('CONTRACTING')} user={user('ce', 'CE')} canEdit={false} />);
    await screen.findByText(/seul le SM/);
    expect(screen.queryByText('Attendu à cette étape')).not.toBeInTheDocument();
  });

  it('says so when a read could not be recorded, instead of showing it as read', async () => {
    failReads = true;
    documents = [doc('n1', 'Note.doc', 'NoteDePresentation', { type: 'application/msword' })];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
    render(<DocumentsSection project={project('EXAMEN_SM')} user={user('sm', 'SM')} canEdit />);
    await userEvent.click(await screen.findByRole('button', { name: 'Télécharger Note.doc' }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ variant: 'destructive', description: expect.stringMatching(/pas été enregistrée/) })
      )
    );
    expect(await screen.findByText('0 sur 1 documents lus')).toBeInTheDocument();
  });

  it('tells the uploader where each file was filed; a file for a piece that has its document is its next version', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    class FakeXhr {
      status = 201;
      responseText = '';
      upload = { onprogress: null };
      onload: (() => void) | null = null;
      withCredentials = false;
      open() {}
      setRequestHeader() {}
      send(form: FormData) {
        const f = form.get('File') as File;
        this.responseText = JSON.stringify({ document: doc(`n-${f.name}`, f.name, String(form.get('Category'))) });
        setTimeout(() => this.onload?.(), 0);
      }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const { container } = render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    await screen.findByRole('button', { name: /Ajouter des documents/ });
    const input = container.querySelector('input[type=file]') as HTMLInputElement;
    await userEvent.click(screen.getByRole('button', { name: /Ajouter des documents/ }));
    await userEvent.upload(input, [
      new File(['x'], 'CPS.pdf', { type: 'application/pdf' }),
      new File(['y'], 'Bordereau.xlsx'),
    ]);
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: expect.stringContaining('Bordereau.xlsx → Autres documents') })
      )
    );
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        description: expect.stringContaining('CPS.pdf → Cahier des prescriptions spéciales (CPS) (nouvelle version)'),
      })
    );
    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Fichier déjà présent' }));
  });
});

describe('DocumentsSection: finding a document and reading in turn', () => {
  const six = () => [
    doc('a1', 'Avis.pdf', 'AvisDeLAppelDOffre'),
    doc('r1', 'RC.pdf', 'Rc'),
    doc('c1', 'CPS.pdf', 'Cps'),
    doc('c2', 'Annexe électrique.pdf', 'Cps', { description: 'Plans' }),
    doc('n1', 'Note.pdf', 'NoteDePresentation'),
    doc('o1', 'Bordereau.xlsx', 'Autre', { uploaderName: 'M. Bennani' }),
  ];

  it('has no search field while the documents fit on a screen', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    await screen.findByText('CPS.pdf');
    expect(screen.queryByRole('searchbox', { name: 'Rechercher un document' })).not.toBeInTheDocument();
  });

  it('filters by name (accents ignored), piece and uploader, and says when nothing matches', async () => {
    documents = six();
    render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    const search = await screen.findByRole('searchbox', { name: 'Rechercher un document' });

    await userEvent.type(search, 'electrique');
    expect(screen.getByText('Annexe électrique.pdf')).toBeInTheDocument();
    expect(screen.queryByText('RC.pdf')).not.toBeInTheDocument();
    expect(screen.getByText('1 sur 6 documents')).toBeInTheDocument();
    // the piece's status is still about all its files
    expect(screen.getByText('(1 sur 2)')).toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, 'bennani');
    expect(screen.getByText('Bordereau.xlsx')).toBeInTheDocument();
    expect(screen.queryByText('Pièces requises')).not.toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, 'introuvable');
    expect(screen.getByText(/Aucun document ne correspond/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Effacer la recherche' })[0]);
    expect(screen.getByText('RC.pdf')).toBeInTheDocument();
  });

  it('opens the next unread required piece from the summary', async () => {
    documents = six();
    reads = ['a1'];
    render(<DocumentsSection project={project('VALIDATION_CE')} user={user('ce', 'CE')} canEdit={false} />);
    await userEvent.click(await screen.findByRole('button', { name: /Reprendre la lecture/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('RC.pdf')).toBeInTheDocument();
  });

  it('offers no reading shortcut once everything is read', async () => {
    documents = [doc('r1', 'RC.pdf', 'Rc')];
    reads = ['r1'];
    render(<DocumentsSection project={project('VALIDATION_CE')} user={user('ce', 'CE')} canEdit={false} />);
    await screen.findByText('1 sur 1 documents lus');
    expect(screen.queryByRole('button', { name: /la lecture/ })).not.toBeInTheDocument();
  });
});

describe('DocumentsSection: sending files', () => {
  /** XMLHttpRequest that answers each request with what `answer` returns, and records what was sent. */
  function fakeXhr(answer: (method: string, url: string, form: FormData) => { status: number; body: unknown }) {
    const sent: { method: string; url: string; name: string; category: string | null }[] = [];
    class FakeXhr {
      status = 0;
      responseText = '';
      upload = { onprogress: null };
      onload: (() => void) | null = null;
      withCredentials = false;
      private method = '';
      private url = '';
      open(method: string, url: string) {
        this.method = method;
        this.url = url;
      }
      setRequestHeader() {}
      send(form: FormData) {
        const f = form.get('File') as File;
        sent.push({
          method: this.method,
          url: this.url,
          name: f.name,
          category: form.get('Category') as string | null,
        });
        const { status, body } = answer(this.method, this.url, form);
        this.status = status;
        this.responseText = JSON.stringify(body);
        setTimeout(() => this.onload?.(), 0);
      }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    return sent;
  }
  const drop = (target: Element, files: File[]) => {
    const dataTransfer = { types: ['Files'], files };
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
  };
  const pdf = (name: string, content = 'x') => new File([content], name, { type: 'application/pdf' });

  it('says why a file cannot be sent, in French, before sending it', () => {
    expect(fileProblem({ name: 'plans.zip', size: 10 })).toMatch(/Format non accepté/);
    expect(fileProblem({ name: 'CPS.PDF', size: 0 })).toMatch(/vide/);
    expect(fileProblem({ name: 'CPS.pdf', size: 11 * 1024 * 1024 })).toBe(
      'Fichier trop volumineux : 11,0 Mo (maximum 10 Mo).'
    );
    expect(fileProblem({ name: 'CPS.docx', size: 10 })).toBeNull();
  });

  it('files what is dropped on a piece in that piece, whatever its name; a piece that has its document takes it as a new version', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    const sent = fakeXhr((method, _u, form) => {
      const f = form.get('File') as File;
      return method === 'PUT'
        ? { status: 200, body: { document: doc('c1', f.name, 'Cps', { fileVersion: 2 }) } }
        : { status: 201, body: { document: doc(`n-${f.name}`, f.name, String(form.get('Category'))) } };
    });
    const { container } = render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    await screen.findByText('CPS.pdf');

    // on a piece that already has its document: the file is its next version, a second file is refused
    drop(container.querySelector('[data-piece="Cps"]')!, [pdf('Annexe technique.pdf'), pdf('plans.pdf')]);
    const cps = container.querySelector('[data-piece="Cps"]') as HTMLElement;
    await waitFor(() => expect(within(cps).getByText('Annexe technique.pdf')).toBeInTheDocument());
    expect(within(cps).queryByText('CPS.pdf')).not.toBeInTheDocument();
    expect(sent).toEqual([
      { method: 'PUT', url: '/api/documents/c1/replace-file', name: 'Annexe technique.pdf', category: null },
    ]);
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Fichier non ajouté', description: expect.stringContaining('plans.pdf') })
    );

    // a refused format is never sent
    drop(container.querySelector('[data-piece="Autre"]') ?? screen.getByTestId('dao-documents-v2'), [
      new File(['z'], 'plans.zip'),
    ]);
    expect(await screen.findByText(/Échec : Format non accepté/)).toBeInTheDocument();
    expect(sent).toHaveLength(1);

    // on the section, outside any piece: filed from the name
    drop(screen.getByTestId('dao-documents-v2'), [pdf('RC_AO.pdf')]);
    await waitFor(() => expect(sent[1]).toMatchObject({ method: 'POST', name: 'RC_AO.pdf', category: 'Rc' }));
    expect(await screen.findByText('RC_AO.pdf')).toBeInTheDocument();
    expect(screen.getAllByText('Manquant')).toHaveLength(2);
  });

  it('gives a reader nowhere to drop files', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    const sent = fakeXhr(() => ({ status: 201, body: {} }));
    const { container } = render(
      <DocumentsSection project={project('VALIDATION_CE')} user={user('st', 'ST')} canEdit={false} />
    );
    await screen.findByText(/seul le CE/);
    drop(container.querySelector('[data-piece="Cps"]')!, [pdf('x.pdf')]);
    expect(sent).toEqual([]);
    expect(screen.queryByText('x.pdf')).not.toBeInTheDocument();
  });

  it('replaces a file in place: the new version shows without reloading the list', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps'), doc('r1', 'RC.pdf', 'Rc')];
    fakeXhr(() => ({
      status: 200,
      // as the API answers: the stored document, without its uploader
      body: { document: doc('c1', 'CPS.docx', 'Cps', { fileVersion: 2, uploaderName: null, uploaderActive: null }) },
    }));
    const { container } = render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    await userEvent.click(await screen.findByRole('button', { name: 'Autres actions : CPS.pdf' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Déposer une nouvelle version/ }));
    const input = container.querySelector('input[type=file]') as HTMLInputElement;
    expect(input.multiple).toBe(false);
    await userEvent.upload(input, new File(['v2'], 'CPS v2.docx'));

    expect(await screen.findByText('CPS.docx')).toBeInTheDocument();
    expect(screen.getByText('Version 2')).toBeInTheDocument();
    expect(screen.getAllByText(/déposé par vous/)).toHaveLength(2); // the uploader is kept (the user's own files say « vous »)
    expect(screen.queryByText('Chargement des documents')).not.toBeInTheDocument();
    expect(listRequests).toBe(1);
  });

  it('shows the API’s refusal in French and never its technical English', async () => {
    fakeXhr((_m, _u, form) =>
      (form.get('File') as File).name === 'a.pdf'
        ? {
            status: 400,
            body: {
              error: { code: 'INVALID_FILE_TYPE', message: 'Le format du fichier « a.pdf » n’est pas accepté.' },
            },
          }
        : { status: 500, body: { error: { code: 'OPERATION_ERROR', message: 'Failed to create document' } } }
    );
    const { container } = render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    expect(await screen.findAllByText('Manquant')).toHaveLength(4);
    drop(container.querySelector('[data-piece="Cps"]')!, [pdf('a.pdf')]);
    drop(container.querySelector('[data-piece="Rc"]')!, [pdf('b.pdf')]);
    expect(await screen.findByText('Échec : Le format du fichier « a.pdf » n’est pas accepté.')).toBeInTheDocument();
    expect(await screen.findByText('Échec : L’envoi a échoué.')).toBeInTheDocument();
    expect(screen.queryByText(/Failed to create/)).not.toBeInTheDocument();
  });
});

describe('document history', () => {
  it('lists versions, changes and reads with who did them, latest first', async () => {
    documents = [doc('c1', 'CPS final.pdf', 'Cps', { fileVersion: 2 })];
    events = [
      {
        kind: 'upload',
        at: '2026-10-20T09:00:00Z',
        userName: 'K. Alaoui',
        userRole: 'ST',
        fileVersion: 1,
        details: { size: 2048 },
      },
      {
        kind: 'read',
        at: '2026-10-21T09:00:00Z',
        userName: 'F. Idrissi',
        userRole: 'SM',
        fileVersion: 1,
        details: { stage: 'EXAMEN_SM', method: 'preview' },
      },
      {
        kind: 'replace',
        at: '2026-10-22T09:00:00Z',
        userName: 'K. Alaoui',
        userRole: 'ST',
        fileVersion: 2,
        details: { previousName: 'CPS.pdf', previousSize: 2048, previousVersion: 1 },
      },
      {
        kind: 'update',
        at: '2026-10-23T09:00:00Z',
        userName: 'K. Alaoui',
        userRole: 'ST',
        details: { before: { Name: 'CPS.pdf', category: 'Cps' }, after: { Name: 'CPS final.pdf', category: null } },
      },
    ];
    render(<DocumentsSection project={project('VALIDATION_CE')} user={user('ce', 'CE')} canEdit={false} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Historique de CPS final.pdf' }));
    const dialog = await screen.findByRole('dialog');
    const lines = (await within(dialog).findAllByRole('listitem')).map(li => li.textContent);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain('Renommé : « CPS.pdf » → « CPS final.pdf »');
    expect(lines[1]).toContain('Fichier remplacé : version 2');
    expect(lines[1]).toContain('Remplace « CPS.pdf » (2 Ko)');
    expect(lines[2]).toContain('Lu (aperçu)');
    expect(lines[2]).toContain('Version 1, remplacée depuis');
    expect(lines[2]).toContain('F. Idrissi (SM)');
    expect(lines[3]).toContain('Fichier déposé');
    expect(within(dialog).getByText(/2 versions du fichier/)).toBeInTheDocument();
  });

  it('names a move between pieces, and falls back to the document for a deposit recorded nowhere else', async () => {
    expect(
      describeEvent(
        {
          kind: 'update',
          at: '',
          details: { before: { Name: 'a.pdf', category: 'Autre' }, after: { Name: null, category: 'Cps' } },
        },
        1
      ).title
    ).toBe('Changé de pièce : Autres documents → Cahier des prescriptions spéciales (CPS)');

    documents = [doc('c1', 'CPS.pdf', 'Cps', { createdAt: '2026-10-20T09:00:00Z' })];
    events = [];
    render(<DocumentsSection project={project('VALIDATION_CE')} user={user('ce', 'CE')} canEdit={false} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Historique de CPS.pdf' }));
    const line = await within(await screen.findByRole('dialog')).findByRole('listitem');
    expect(line.textContent).toContain('Fichier déposé');
    expect(line.textContent).toContain('K. Alaoui');
  });

  it('offers a retry when the history cannot be loaded', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    render(<DocumentsSection project={project('VALIDATION_CE')} user={user('ce', 'CE')} canEdit={false} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Historique de CPS.pdf' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Impossible de charger l’historique.')).toBeInTheDocument();
    events = [{ kind: 'upload', at: '2026-10-20T09:00:00Z', userName: 'K. Alaoui', userRole: 'ST', fileVersion: 1 }];
    await userEvent.click(within(dialog).getByRole('button', { name: /Réessayer/ }));
    expect(await within(dialog).findByText('Fichier déposé')).toBeInTheDocument();
  });
});

describe('document preview', () => {
  const openRc = async (stage = 'VALIDATION_CE', role = 'CE') => {
    documents = [doc('r1', 'RC.pdf', 'Rc')];
    render(<DocumentsSection project={project(stage)} user={user(role.toLowerCase(), role)} canEdit={false} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lire RC.pdf' }));
    return screen.findByRole('dialog');
  };

  it('asks the API for the bytes without Content-Disposition', async () => {
    await openRc();
    await waitFor(() =>
      expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u) === '/api/documents/r1/download?preview=true')).toBe(
        true
      )
    );
  });

  it('says why access failed, offers no pointless download, and records nothing', async () => {
    downloadStatus = 403;
    const dialog = await openRc();
    expect(await within(dialog).findByText('Vous n’avez pas accès à ce document.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Télécharger/ })).not.toBeInTheDocument();
    expect(posted).toEqual([]);
  });

  it('offers a retry when the server failed, and recovers', async () => {
    downloadStatus = 503;
    const dialog = await openRc();
    expect(await within(dialog).findByText('Le serveur n’a pas pu fournir le fichier.')).toBeInTheDocument();
    downloadStatus = 200;
    await userEvent.click(within(dialog).getByRole('button', { name: /Réessayer/ }));
    expect(await within(dialog).findByRole('img', { name: 'Page 1 sur 2' })).toBeInTheDocument();
  });

  it('names a password-protected PDF instead of a generic failure', async () => {
    pdfOpenError = Object.assign(new Error('No password given'), { name: 'PasswordException' });
    const dialog = await openRc();
    expect(await within(dialog).findByText('Ce PDF est protégé par un mot de passe.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Télécharger/ })).toBeInTheDocument();
    expect(posted).toEqual([]);
  });

  it('moves to the next piece without closing, and counts each piece it shows', async () => {
    documents = [doc('r1', 'RC.pdf', 'Rc'), doc('c1', 'CPS.pdf', 'CPS')];
    render(<DocumentsSection project={project('VALIDATION_CE')} user={user('ce', 'CE')} canEdit={false} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lire RC.pdf' }));
    const dialog = await screen.findByRole('dialog');
    const nav = within(dialog).getByRole('navigation', { name: 'Documents' });
    expect(nav).toHaveTextContent(/\d sur 2/);
    const [first, second] = within(nav).getByText(/sur 2/).textContent!.startsWith('1')
      ? ['RC.pdf', 'CPS.pdf']
      : ['CPS.pdf', 'RC.pdf'];
    expect(within(dialog).getByRole('heading', { name: first })).toBeInTheDocument();
    await finishDrawing(() => expect(posted).toHaveLength(1));
    const step = within(nav).getByRole('button', {
      name: first === 'RC.pdf' ? 'Document suivant' : 'Document précédent',
    });
    await userEvent.click(step);
    const next = await screen.findByRole('dialog');
    expect(within(next).getByRole('heading', { name: second })).toBeInTheDocument();
    await waitFor(() =>
      expect(vi.mocked(fetch).mock.calls.filter(([u]) => String(u).endsWith('/download?preview=true'))).toHaveLength(2)
    );
    await finishDrawing(() => expect(posted.sort()).toEqual(['c1', 'r1']));
  });

  it('shows in the dialog when the read was not recorded, and retries it', async () => {
    failReads = true;
    const dialog = await openRc();
    expect(within(dialog).getByText(/Lecture requise/)).toBeInTheDocument();
    await finishDrawing(() =>
      expect(within(dialog).getByText('La lecture n’a pas été enregistrée.')).toBeInTheDocument()
    );
    failReads = false;
    await userEvent.click(within(dialog).getByRole('button', { name: /Réessayer/ }));
    expect(await within(dialog).findByText('Lecture enregistrée')).toBeInTheDocument();
    expect(posted).toEqual(['r1']);
  });
});

describe('preview rendering helpers', () => {
  it('drops anything in a Word document that could run or navigate away unsafely', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <a id="js" href="javascript:alert(1)">x</a>
      <a id="ext" href="https://www.onssa.gov.ma">site</a>
      <a id="toc" href="#_Toc1">sommaire</a>
      <a id="file" href="file:///c:/secret">f</a>
      <iframe srcdoc="<script>alert(1)</script>"></iframe>
      <span id="ev" onclick="alert(1)">t</span>
      <span id="badlang" lang="null">a</span><span id="fr" lang="fr-FR">b</span><img id="pic" src="blob:x">`;
    sanitizeRenderedDocument(root);
    expect(root.querySelector('#badlang')!.hasAttribute('lang')).toBe(false);
    expect(root.querySelector('#fr')!.getAttribute('lang')).toBe('fr-FR');
    expect(root.querySelector('#pic')!.getAttribute('alt')).toBe('');
    expect(root.querySelector('#js')!.hasAttribute('href')).toBe(false);
    expect(root.querySelector('#file')!.hasAttribute('href')).toBe(false);
    expect(root.querySelector('#ext')!.getAttribute('target')).toBe('_blank');
    expect(root.querySelector('#ext')!.getAttribute('rel')).toBe('noopener noreferrer');
    expect(root.querySelector('#toc')!.getAttribute('href')).toBe('#_Toc1');
    expect(root.querySelector('iframe')).toBeNull();
    expect(root.querySelector('#ev')!.hasAttribute('onclick')).toBe(false);
  });

  it('lets a Word document load nothing from the network (a linked picture would tell its author who read it)', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <img id="remote" src="https://tracker.example/p.gif">
      <img id="embedded" src="blob:http://app/1">
      <svg><image id="svgimg" href="https://tracker.example/q.png"></image></svg>
      <span id="bg" style="color: red; background-image: url('https://tracker.example/b.png')">t</span>
      <style>@import url(https://tracker.example/s.css); .a { background: url("https://x/y.png") } .b { background: url(blob:http://app/2) }</style>`;
    sanitizeRenderedDocument(root);
    expect(root.querySelector('#remote')!.hasAttribute('src')).toBe(false);
    expect(root.querySelector('#embedded')!.getAttribute('src')).toBe('blob:http://app/1');
    expect(root.querySelector('#svgimg')!.hasAttribute('href')).toBe(false);
    expect(root.querySelector('#bg')!.getAttribute('style')).not.toContain('tracker');
    expect(root.querySelector('#bg')!.getAttribute('style')).toContain('color: red');
    const css = root.querySelector('style')!.textContent!;
    expect(css).not.toContain('tracker');
    expect(css).not.toContain('https://x');
    expect(css).toContain('blob:http://app/2');
  });

  it('reports how much of the file has arrived, and ends at all of it', async () => {
    const seen: number[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('%PDF-1.7 abcdef', {
            status: 200,
            headers: { 'content-length': '15', 'content-type': 'application/pdf' },
          })
      )
    );
    const blob = await fetchFile({ id: 'd1' }, { preview: true, onProgress: p => seen.push(p) });
    expect(blob.size).toBe(15);
    expect(blob.type).toBe('application/pdf');
    expect(seen.at(-1)).toBe(1);
  });

  it('formats spreadsheet numbers the way Excel shows them', () => {
    const nb = (s: string) => s.replace(/\s/g, ' '); // fr-FR groups with narrow no-break spaces
    expect(nb(formatNumber(1234.5, 'General'))).toBe('1234,5'); // General keeps the decimals
    expect(nb(formatNumber(1234567.891, '#,##0.00'))).toBe('1 234 567,89');
    expect(nb(formatNumber(0.155, '0.0%'))).toBe('15,5 %');
    expect(nb(formatNumber(1500, '#,##0.00 "DH";[Red]-#,##0.00 "DH"'))).toBe('1 500,00 DH');
    expect(nb(formatNumber(42, '0'))).toBe('42');
    expect(columnName(1)).toBe('A');
    expect(columnName(27)).toBe('AA');
    expect(columnName(52)).toBe('AZ');
  });
});

describe('per-version reviews (document versions, step 5)', () => {
  beforeEach(() => {
    // Radix's radio group measures itself; jsdom has no ResizeObserver
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  const piece = (id: string, state: string | null, over: Record<string, unknown> = {}) => ({
    documentId: id,
    name: 'CPS.pdf',
    category: 'Cps',
    currentVersion: 1,
    reviewedHere: true,
    requiredHere: true,
    state,
    openFindings: 0,
    ...over,
  });
  const dossier = (stage: string, documents: unknown[], over: Record<string, unknown> = {}) => ({
    stage,
    reviewStage: true,
    reviewerRole: 'SM',
    reviewsRequired: true,
    documents,
    reviews: [],
    missing: [],
    ...over,
  });
  const rejectedV1 = {
    id: 'r1',
    documentId: 'c1',
    version: 1,
    stage: 'EXAMEN_SM',
    decision: 'rejected',
    reviewerId: 'sm',
    reviewerName: 'S. Marché',
    at: '2026-11-16T09:00:00Z',
    findings: [
      {
        id: 'f1',
        kind: 'motif',
        documentId: 'c1',
        version: 1,
        stage: 'EXAMEN_SM',
        category: 'incomplete',
        categoryLabel: 'Pièce incomplète',
        reference: 'Art. 5',
        text: 'Le délai d’exécution manque.',
        createdByName: 'S. Marché',
        at: '2026-11-16T09:00:00Z',
      },
    ],
  };

  it('the reviewer decides on a read version, and « non conforme » needs a motif', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    reads = ['c1'];
    reviews = dossier('EXAMEN_SM', [piece('c1', 'pending')]);
    render(<DocumentsSection project={project('EXAMEN_SM')} user={user('sm', 'SM')} canEdit={false} />);

    expect(await screen.findByText('En attente d’examen')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Décider : CPS.pdf' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Non conforme/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Enregistrer la décision/ }));
    expect(within(dialog).getByText('Écrivez au moins 5 caractères.')).toBeInTheDocument();
    expect(decisions).toHaveLength(0);

    await userEvent.type(within(dialog).getByRole('textbox', { name: /^Motif/ }), 'Le délai manque.');
    await userEvent.click(within(dialog).getByRole('button', { name: /Enregistrer la décision/ }));
    await waitFor(() =>
      expect(decisions).toEqual([
        { version: 1, decision: 'rejected', findings: [{ category: 'incomplete', text: 'Le délai manque.' }] },
      ])
    );
  });

  it('offers no decision before the version is read', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    reviews = dossier('EXAMEN_SM', [piece('c1', 'pending')]);
    render(<DocumentsSection project={project('EXAMEN_SM')} user={user('sm', 'SM')} canEdit={false} />);
    expect(await screen.findByText('En attente d’examen')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Décider : CPS.pdf' })).not.toBeInTheDocument();
    expect(screen.getByText(/0 sur 1 pièces examinées/)).toBeInTheDocument();
  });

  it('the badge says the decision in words, with an icon, not by colour alone', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    reviews = dossier('EXAMEN_SM', [piece('c1', 'rejected', { decidedBy: 'S. Marché' })], { reviews: [rejectedV1] });
    render(<DocumentsSection project={project('EXAMEN_SM')} user={user('ce', 'CE')} canEdit={false} />);
    const badge = await screen.findByText('Non conforme');
    expect(badge.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Le délai d’exécution manque.')).toBeInTheDocument();
  });

  it('the editor answers a motif only once a new version is in', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    reviews = dossier('ELABORATION', [piece('c1', null, { reviewedHere: false })], {
      reviewStage: false,
      reviewerRole: null,
      reviews: [rejectedV1],
    });
    const first = render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    expect(await screen.findByText(/Déposez une nouvelle version/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Répondre' })).not.toBeInTheDocument();
    first.unmount();

    documents = [doc('c1', 'CPS.pdf', 'Cps', { fileVersion: 2 })];
    render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    await userEvent.click(await screen.findByRole('button', { name: 'Répondre' }));
    await userEvent.type(screen.getByRole('textbox', { name: /Ce qui a été corrigé/ }), 'Délai ajouté à l’article 5.');
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer la réponse/ }));
    await waitFor(() => expect(answers).toEqual([{ text: 'Délai ajouté à l’article 5.' }]));
  });

  it('the uploader gets the upload button in the point; a colleague is told who can replace the file', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    const editing = (userId: string) => {
      reviews = dossier('ELABORATION', [piece('c1', null, { reviewedHere: false })], {
        reviewStage: false,
        reviewerRole: null,
        reviews: [rejectedV1],
      });
      return render(<DocumentsSection project={project('ELABORATION')} user={user(userId, 'ST')} canEdit />);
    };

    const owner = editing('st');
    // the point's own button (the piece's row has one too, named after the piece)
    const button = await screen.findByRole('button', { name: 'Déposer une nouvelle version' });
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    await userEvent.click(button);
    expect(click).toHaveBeenCalled(); // the file picker opens, for one file
    click.mockRestore();
    owner.unmount();

    editing('st-2');
    expect(
      await screen.findByText(/Seul K\. Alaoui, qui a déposé ce fichier, peut en déposer une nouvelle version\./)
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Déposer une nouvelle version/ })).not.toBeInTheDocument();
  });

  it('a withdrawal always asks why', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps')];
    render(<DocumentsSection project={project('ELABORATION')} user={user('st', 'ST')} canEdit />);
    await userEvent.click(await screen.findByRole('button', { name: 'Autres actions : CPS.pdf' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Retirer du dossier/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Retirer du dossier' }));
    expect(within(dialog).getByText('Indiquez le motif (5 caractères au moins).')).toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);

    await userEvent.type(within(dialog).getByRole('textbox', { name: /Motif du retrait/ }), 'Doublon du CPS');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Retirer du dossier' }));
    await waitFor(() =>
      expect(
        vi
          .mocked(fetch)
          .mock.calls.some(
            ([u, init]) => init?.method === 'DELETE' && String(u) === '/api/documents/c1?reason=Doublon%20du%20CPS'
          )
      ).toBe(true)
    );
  });
});
