import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { guessCategory, requiredToSubmit } from '@/lib/document-categories';
import { getRequiredDocumentsForStage } from '@/lib/required-documents-config';
import { formatSize, kindOf, canPreview } from '../file-kinds';
import { columnName, formatNumber, sanitizeRenderedDocument } from '../office-preview';

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'p1' }) }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

// pdf.js in jsdom (no canvas, no worker): a 2-page document whose drawing the test finishes by hand
let finishDrawing: () => void = () => undefined;
vi.mock('pdfjs-dist', () => {
  // each render waits for the test: no drawing finished by one test leaks into the next
  let pending: (() => void)[] = [];
  finishDrawing = () => {
    pending.forEach(resolve => resolve());
    pending = [];
  };
  const page = {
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
  type: name.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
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
      if (url.startsWith('/api/documents/dao/')) return new Response(JSON.stringify({ data: documents }), { status: 200 });
      if (init?.method === 'PATCH') {
        patches.push(JSON.parse(String(init.body)));
        return new Response('{}', { status: 200 });
      }
      if (url.includes('/download'))
        return downloadStatus === 200 ? new Response(new Blob(['%PDF']), { status: 200 }) : new Response('{}', { status: downloadStatus });
      return new Response('{}', { status: 404 });
    })
  );
}

const project = (stage: string) => ({ id: 'p1', dao: { stage } });
const user = (id: string, role: string) => ({ id, role, fullName: role, email: '', password: '', isActive: true }) as never;

beforeEach(() => {
  window.__SIGAO_FLAGS__ = { DAO_DOCUMENTS_V2: true };
  documents = [];
  reads = [];
  posted.length = 0;
  patches.length = 0;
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

    expect(await screen.findByText('2 sur 4 pièces requises · 2 documents')).toBeInTheDocument();
    expect(screen.getByText(/Manque : Règlement de consultation \(RC\), Note de présentation/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ajouter le RC/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ajouter la note/ })).toBeInTheDocument();
    expect(screen.getAllByText('Manquant')).toHaveLength(2);
    // own files can be managed
    expect(screen.getByRole('button', { name: 'Autres actions : CPS.docx' })).toBeInTheDocument();
  });

  it('never calls anything missing while the list is loading or failed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })));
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
    finishDrawing();
    await waitFor(() => expect(posted).toEqual(['r1']));
    await waitFor(() => expect(screen.getByText('2 sur 4 documents lus')).toBeInTheDocument());
  });

  it('counts an old .doc as read only once it is downloaded', async () => {
    documents = [doc('n1', 'Note.doc', 'NoteDePresentation', { type: 'application/msword' })];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
    render(<DocumentsSection project={project('VALIDATION_SM')} user={user('sm', 'SM')} canEdit />);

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
    const input = within(dialog).getByLabelText('Nom du fichier');
    expect(input).toHaveValue('CPS');
    expect(within(dialog).getByText('.docx')).toBeInTheDocument();

    await userEvent.clear(input);
    await userEvent.type(input, 'CPS/final');
    expect(within(dialog).getByText(/ne peut pas contenir/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Enregistrer/ })).toBeDisabled();

    await userEvent.clear(input);
    await userEvent.type(input, 'CPS final');
    await userEvent.click(within(dialog).getByRole('button', { name: /Enregistrer/ }));
    await waitFor(() => expect(patches).toEqual([{ name: 'CPS final.docx' }]));
    expect(await screen.findByText('CPS final.docx')).toBeInTheDocument();
  });

  it('shows which version of a replaced file is current', async () => {
    documents = [doc('c1', 'CPS.pdf', 'Cps', { fileVersion: 3 })];
    render(<DocumentsSection project={project('VALIDATION_SM')} user={user('sm', 'SM')} canEdit />);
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
    render(<DocumentsSection project={project('VALIDATION_SM')} user={user('sm', 'SM')} canEdit />);
    await userEvent.click(await screen.findByRole('button', { name: 'Télécharger Note.doc' }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive', description: expect.stringMatching(/pas été enregistrée/) }))
    );
    expect(await screen.findByText('0 sur 1 documents lus')).toBeInTheDocument();
  });

  it('tells the uploader where each file was filed, and flags a second copy of the same file', async () => {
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
    await userEvent.upload(input, [new File(['x'], 'CPS.pdf', { type: 'application/pdf' }), new File(['y'], 'Bordereau.xlsx')]);
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: expect.stringContaining('Bordereau.xlsx → Autres documents') })
      )
    );
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Fichier déjà présent' }));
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
      expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u) === '/api/documents/r1/download?preview=true')).toBe(true)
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

  it('shows in the dialog when the read was not recorded, and retries it', async () => {
    failReads = true;
    const dialog = await openRc();
    expect(within(dialog).getByText(/Lecture requise/)).toBeInTheDocument();
    finishDrawing();
    expect(await within(dialog).findByText('La lecture n’a pas été enregistrée.')).toBeInTheDocument();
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
