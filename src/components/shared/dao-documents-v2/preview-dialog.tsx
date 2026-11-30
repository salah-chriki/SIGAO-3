'use client';

import * as React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { DossierDocument } from './use-dao-documents';
import { KIND_LABEL, canPreview, formatDate, formatSize, kindOf, type FileKind } from './file-kinds';
import {
  PreviewError,
  Preparing,
  fetchFile,
  isAbort,
  saveBlob,
  toPreviewError,
  type PreviewErrorKind,
} from './preview-shared';
import { PdfPreview } from './pdf-preview';
import { ExcelPreview, ImagePreview, WordPreview } from './office-preview';
import { logger } from '@/lib/logger';

export { fetchFile, saveBlob, downloadFailureMessage } from './preview-shared';

/** What the reader should know, and can do, for each reason a preview failed. */
function failureCopy(
  kind: PreviewErrorKind,
  label: string
): { title: string; body: string; retry: boolean; download: boolean } {
  switch (kind) {
    case 'unauthorized':
      return {
        title: 'Votre session a expiré.',
        body: 'Reconnectez-vous, puis rouvrez le document.',
        retry: false,
        download: false,
      };
    case 'forbidden':
      return {
        title: 'Vous n’avez pas accès à ce document.',
        body: 'Il relève d’un DAO hors de votre périmètre. Si c’est une erreur, contactez l’administrateur.',
        retry: false,
        download: false,
      };
    case 'not-found':
      return {
        title: 'Le fichier est introuvable sur le serveur.',
        body: 'Il a peut-être été supprimé ou remplacé entre-temps. Rechargez la page pour voir la liste à jour.',
        retry: false,
        download: false,
      };
    case 'network':
      return {
        title: 'Le fichier n’a pas pu être récupéré.',
        body: 'La connexion a été interrompue. Vérifiez le réseau puis réessayez.',
        retry: true,
        download: false,
      };
    case 'server':
      return {
        title: 'Le serveur n’a pas pu fournir le fichier.',
        body: 'Réessayez dans un instant. Si le problème persiste, téléchargez le fichier.',
        retry: true,
        download: true,
      };
    case 'password':
      return {
        title: 'Ce PDF est protégé par un mot de passe.',
        body: 'L’aperçu ne peut pas l’ouvrir. Téléchargez-le et ouvrez-le avec le mot de passe communiqué par le déposant, ou demandez-lui une version sans mot de passe.',
        retry: false,
        download: true,
      };
    case 'damaged':
      return {
        title: `Ce fichier ne peut pas être lu comme un document ${label}.`,
        body: 'Il est peut-être endommagé, incomplet ou d’un autre format que son extension. Téléchargez-le pour essayer de l’ouvrir, ou demandez au déposant de le déposer à nouveau.',
        retry: false,
        download: true,
      };
    default:
      return {
        title: 'L’aperçu n’a pas pu être affiché.',
        body: 'Réessayez, ou téléchargez le fichier pour le lire.',
        retry: true,
        download: true,
      };
  }
}

type ReadState = 'idle' | 'saving' | 'saved' | 'failed';

/** Moving to the neighbouring documents of the list the dialog was opened from, without closing it. */
export interface PreviewNavigation {
  /** 1-based position of this document in the list */
  position: number;
  total: number;
  onPrevious?: () => void;
  onNext?: () => void;
}

/**
 * Shows a document in the page (PDF, image, Word, Excel; decision 8) and reports when its content is actually on
 * screen, in a visible tab, which is what records the read: once per opening, never on failure. Old formats (.doc,
 * .xls) can't be shown: downloading them is the read.
 *
 * `onRead` may return whether the server recorded the read (or a promise of it): the dialog then says "Lecture
 * enregistrée", or that it wasn't, with a retry. Returning nothing means there was nothing to record.
 */
export function PreviewDialog(props: PreviewDialogProps) {
  // full screen is the reader's choice for the whole session of reading; everything else belongs to one document
  // (its bytes, its read, its viewer state), so moving to another document starts those afresh
  const [full, setFull] = React.useState(false);
  // Moving to another document remounts the dialog's content, and Radix then "closes" the old one: its focus return
  // (to the row the dialog was opened from) must not run, the keyboard stays in the new document.
  const moving = React.useRef(false);
  const { navigation, onCloseAutoFocus } = props;
  const move = (go?: () => void) =>
    go &&
    (() => {
      moving.current = true;
      go();
    });
  return (
    <PreviewDialogBody
      key={`${props.doc.id}:${props.doc.fileVersion ?? 1}`}
      {...props}
      navigation={
        navigation && { ...navigation, onPrevious: move(navigation.onPrevious), onNext: move(navigation.onNext) }
      }
      onCloseAutoFocus={e => {
        if (moving.current) {
          moving.current = false;
          e.preventDefault();
          return;
        }
        onCloseAutoFocus(e);
      }}
      full={full}
      setFull={setFull}
    />
  );
}

interface PreviewDialogProps {
  doc: DossierDocument;
  /** the viewer must read this piece: say so when it's recorded */
  readRequired: boolean;
  onRead: (how: 'viewed' | 'downloaded') => boolean | void | Promise<boolean | void>;
  onCloseAutoFocus: (e: Event) => void;
  /** previous / next document in the list the dialog was opened from */
  navigation?: PreviewNavigation;
}

interface LoadState {
  key: string;
  blob: Blob | null;
  error: PreviewError | null;
  progress: number | null;
}
const NOT_LOADED: Omit<LoadState, 'key'> = { blob: null, error: null, progress: null };

function PreviewDialogBody({
  doc,
  readRequired,
  onRead,
  onCloseAutoFocus,
  navigation,
  full,
  setFull,
}: PreviewDialogProps & { full: boolean; setFull: React.Dispatch<React.SetStateAction<boolean>> }) {
  const kind = kindOf(doc.name, doc.type);
  const previewable = canPreview(kind);
  const [attempt, setAttempt] = React.useState(0);
  // the file, its failure and the download's progress, for one version of the document and attempt: a new one starts
  // empty
  const key = `${doc.id}
${doc.fileVersion}
${previewable}
${attempt}`;
  const [load, setLoad] = React.useState<LoadState | null>(null);
  const { blob, error, progress } = load?.key === key ? load : NOT_LOADED;
  const updateLoad = (patch: Partial<Omit<LoadState, 'key'>>) =>
    setLoad(l => ({ ...(l?.key === key ? l : NOT_LOADED), ...patch, key }));
  const [shown, setShown] = React.useState(false);
  const [readState, setReadState] = React.useState<ReadState>('idle');
  const [lastHow, setLastHow] = React.useState<'viewed' | 'downloaded'>('viewed');
  const [downloading, setDownloading] = React.useState(false);
  const [downloadError, setDownloadError] = React.useState<string | null>(null);

  const onReadRef = React.useRef(onRead);
  React.useEffect(() => {
    onReadRef.current = onRead;
  });
  const recorded = React.useRef(false);
  // a read waiting for the tab to become visible must not be recorded once the dialog is gone
  const stopWaiting = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => stopWaiting.current?.(), []);

  React.useEffect(() => {
    if (!previewable) return;
    const controller = new AbortController();
    fetchFile(doc, {
      preview: true,
      signal: controller.signal,
      // whole tenths: enough to see it move, without a re-render (and an announcement) per network chunk
      onProgress: share => updateLoad({ progress: Math.floor(share * 10) / 10 }),
    })
      .then(blob => updateLoad({ blob }))
      .catch(e => {
        if (isAbort(e)) return;
        report(e);
      });
    // an explicit AbortError reason: a bare abort() surfaces as "signal is aborted without reason" in the dev overlay
    return () => controller.abort(new DOMException('Aperçu fermé', 'AbortError'));
    // a new file version is a new file; anything else about the row doesn't change the bytes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, doc.fileVersion, previewable, attempt]);

  function report(e: unknown) {
    const err = toPreviewError(e);
    // the reason never reaches the reader as a stack trace, but support can find it in the console
    logger.warn(`[aperçu] ${doc.name}: ${err.kind}`, err.cause ?? err.message);
    updateLoad({ error: err });
  }

  const record = React.useCallback(async (how: 'viewed' | 'downloaded') => {
    setLastHow(how);
    setReadState('saving');
    try {
      const result = await onReadRef.current(how);
      setReadState(result === false ? 'failed' : 'saved');
    } catch {
      setReadState('failed');
    }
  }, []);

  /** The content is on screen: count it once, and only while the tab is actually visible. */
  const rendered = React.useCallback(() => {
    setShown(true);
    if (recorded.current) return;
    const go = () => {
      if (recorded.current) return;
      recorded.current = true;
      void record('viewed');
    };
    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') return go();
    if (stopWaiting.current) return;
    const onVisible = () => {
      if (document.visibilityState === 'hidden') return;
      stopWaiting.current?.();
      go();
    };
    document.addEventListener('visibilitychange', onVisible);
    stopWaiting.current = () => {
      document.removeEventListener('visibilitychange', onVisible);
      stopWaiting.current = null;
    };
  }, [record]);

  const download = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      saveBlob(blob ?? (await fetchFile(doc)), doc.name);
      setShown(true);
      if (!recorded.current) {
        recorded.current = true;
        void record('downloaded');
      }
    } catch (e) {
      const err = toPreviewError(e);
      setDownloadError(failureCopy(err.kind, KIND_LABEL[kind]).title);
    } finally {
      setDownloading(false);
    }
  };

  const failure = error ? failureCopy(error.kind, KIND_LABEL[kind]) : null;
  const canDownload = !failure || failure.download;

  return (
    <DialogContent
      className={cn(
        'flex flex-col gap-3 p-4 sm:p-6',
        full
          ? 'h-dvh max-h-dvh w-screen max-w-none rounded-none border-0'
          : 'h-[calc(100dvh-2rem)] max-w-5xl sm:h-[92dvh]'
      )}
      onCloseAutoFocus={onCloseAutoFocus}
      // the reading area is where the keyboard goes first: arrows and Page Down scroll the document
      onOpenAutoFocus={e => {
        e.preventDefault();
        (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>('[data-preview-scroller]')?.focus();
      }}
    >
      <Button
        size="icon"
        variant="ghost"
        className="absolute right-12 top-3 hidden size-8 text-muted-foreground sm:inline-flex"
        onClick={() => setFull(f => !f)}
        aria-pressed={full}
        aria-label={full ? 'Quitter le plein écran' : 'Plein écran'}
        title={full ? 'Quitter le plein écran' : 'Plein écran'}
      >
        {full ? <Minimize2 /> : <Maximize2 />}
      </Button>
      <DialogHeader className="sm:pr-20">
        <DialogTitle className="break-words text-base sm:text-lg [overflow-wrap:anywhere]">{doc.name}</DialogTitle>
        <DialogDescription>
          {[
            KIND_LABEL[kind],
            formatSize(doc.size),
            doc.uploaderName && `déposé par ${doc.uploaderName}`,
            (doc.fileVersion ?? 1) > 1
              ? `version ${doc.fileVersion}${doc.updatedAt ? `, remplacée le ${formatDate(doc.updatedAt)}` : ''}`
              : doc.updatedAt && `le ${formatDate(doc.updatedAt)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </DialogDescription>
        {readRequired && <ReadStatus state={readState} shown={shown} onRetry={() => void record(lastHow)} />}
      </DialogHeader>
      <div
        // a spreadsheet scrolls in its own grid, which takes the keyboard: this area is then not a stop of its own
        tabIndex={kind === 'excel' && blob && !error ? -1 : 0}
        role="region"
        aria-label={`Contenu de ${doc.name}`}
        data-preview-scroller
        className={cn(
          'min-h-0 flex-1 rounded-md border bg-muted-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          // the spreadsheet scrolls inside its own grid, so its headers stay in view. The others scroll here, on both
          // axes; overscroll-contain stops a sideways swipe that reaches the edge from going "back" in the browser.
          kind === 'excel' && blob && !error ? 'overflow-hidden' : 'overflow-auto overscroll-contain'
        )}
      >
        {failure && (
          <div role="alert" className="flex items-start gap-3 p-6 text-sm">
            <AlertCircle className="mt-1 h-5 w-5 shrink-0 text-destructive" aria-hidden />
            <div className="flex flex-col items-start gap-1">
              <p className="font-medium text-destructive">{failure.title}</p>
              <p className="text-muted-foreground">{failure.body}</p>
              {failure.retry && (
                <Button size="sm" variant="outline" className="mt-2" onClick={() => setAttempt(a => a + 1)}>
                  <RefreshCw /> Réessayer
                </Button>
              )}
            </div>
          </div>
        )}
        {!failure && previewable && !blob && <Preparing label={KIND_LABEL[kind]} progress={progress} />}
        {!failure && blob && <Viewer kind={kind} blob={blob} name={doc.name} onRendered={rendered} onError={report} />}
        {!previewable && (
          <div className="p-6 text-sm">
            <p className="font-medium">Aperçu impossible pour le format {KIND_LABEL[kind]}.</p>
            <p className="mt-1 text-muted-foreground">
              Téléchargez le fichier pour l’ouvrir dans{' '}
              {kind === 'legacy-excel' ? 'Excel' : kind === 'legacy-word' ? 'Word' : 'l’application adaptée'}
              {readRequired && ' : le téléchargement l’enregistre comme lu'}.
              {(kind === 'legacy-word' || kind === 'legacy-excel') &&
                ' Pour éviter ce cas, demandez un .docx, un .xlsx ou un PDF.'}
            </p>
          </div>
        )}
      </div>
      <DialogFooter className="items-center gap-2 sm:gap-3">
        {navigation && navigation.total > 1 && (
          <nav aria-label="Documents" className="flex items-center justify-between gap-1 sm:mr-auto sm:justify-start">
            <Button
              variant="ghost"
              size="sm"
              onClick={navigation.onPrevious}
              disabled={!navigation.onPrevious}
              aria-label="Document précédent"
            >
              <ChevronLeft /> <span className="hidden sm:inline">Précédent</span>
            </Button>
            <span className="px-1 text-sm tabular-nums text-muted-foreground">
              {navigation.position} sur {navigation.total}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={navigation.onNext}
              disabled={!navigation.onNext}
              aria-label="Document suivant"
            >
              <span className="hidden sm:inline">Suivant</span> <ChevronRight />
            </Button>
          </nav>
        )}
        {downloadError && (
          <p role="alert" className="text-sm text-destructive sm:mr-auto">
            Téléchargement impossible : {downloadError}
          </p>
        )}
        {canDownload && (
          <Button variant={previewable && !failure ? 'outline' : 'default'} onClick={download} disabled={downloading}>
            {downloading ? <Loader2 className="animate-spin" /> : <Download />} Télécharger
          </Button>
        )}
      </DialogFooter>
    </DialogContent>
  );
}

function Viewer({
  kind,
  blob,
  name,
  onRendered,
  onError,
}: {
  kind: FileKind;
  blob: Blob;
  name: string;
  onRendered: () => void;
  onError: (e: PreviewError) => void;
}) {
  switch (kind) {
    case 'pdf':
      return <PdfPreview blob={blob} title={name} onRendered={onRendered} onError={onError} />;
    case 'image':
      return <ImagePreview blob={blob} alt={name} onRendered={onRendered} onError={onError} />;
    case 'word':
      return <WordPreview blob={blob} onRendered={onRendered} onError={onError} />;
    case 'excel':
      return <ExcelPreview blob={blob} onRendered={onRendered} onError={onError} />;
    default:
      return null;
  }
}

/** Where the required read stands: on its way to the server, recorded, or not recorded (with a retry). */
function ReadStatus({ state, shown, onRetry }: { state: ReadState; shown: boolean; onRetry: () => void }) {
  return (
    <p aria-live="polite" className="flex min-h-6 flex-wrap items-center gap-x-2 text-sm">
      {state === 'idle' && !shown && (
        <span className="text-muted-foreground">
          Lecture requise : elle est enregistrée dès que le document s’affiche.
        </span>
      )}
      {state === 'saving' && (
        <span className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Enregistrement de la lecture…
        </span>
      )}
      {state === 'saved' && (
        <span className="flex items-center gap-2 font-medium text-success">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Lecture enregistrée
        </span>
      )}
      {state === 'failed' && (
        <>
          <span className="flex items-center gap-2 font-medium text-destructive">
            <AlertCircle className="h-4 w-4" aria-hidden /> La lecture n’a pas été enregistrée.
          </span>
          <Button size="sm" variant="outline" className="h-7 px-2" onClick={onRetry}>
            <RefreshCw /> Réessayer
          </Button>
        </>
      )}
    </p>
  );
}
