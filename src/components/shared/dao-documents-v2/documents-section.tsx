'use client';

/**
 * "Documents du DAO" v2 (ux-audit/documents-du-dao-phase3-metrics-policy.md). The section answers "is this dossier
 * complete, and what is missing?" (author) or "have I read every required piece?" (validator) first, and lets the
 * user act on any document where it sits. No modes, every change saved immediately. Behind DAO_DOCUMENTS_V2.
 */

import * as React from 'react';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  CircleDashed,
  ClipboardCheck,
  Flag,
  Download,
  Eye,
  History,
  Loader2,
  Lock,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingRegion } from '@/components/ui/loading-skeletons';
import { StatusBadge } from '@/components/ui/status-badge';
import { Meter } from './meter';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { useDocumentStore } from '@/stores/document-store';
import {
  DOSSIER_PIECES,
  READING_STAGES,
  guessCategory,
  holdsOneDocument,
  pieceOf,
  type DossierPiece,
} from '@/lib/document-categories';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import type { DocumentCategory, ProjectStage } from '@/lib/types';
import type { EditableDaoDocumentsProps } from '../document-management/types';
import { ROW_BUTTON, ROW_CONTROL, ROW_TARGET } from '@/components/shared/row-link';
import { cn } from '@/lib/utils';
import { matchesSearch, searchWords } from '@/lib/search-text';
import { useDaoDocuments, type DossierDocument, type PendingUpload } from './use-dao-documents';
import { PreviewDialog, downloadFailureMessage, fetchFile, saveBlob } from './preview-dialog';
import { HistoryDialog } from './history-dialog';
import { ACCEPT, formatDate, isLegacy, kindOf } from './file-kinds';
import { FileDropZone, FileRow, FileRowList } from '../file-upload';
import { useDaoReviews } from '@/hooks/use-dao-reviews';
import {
  decisionsOf,
  openFindingsOf,
  submitBlockedByReviews,
  type DossierReviews,
  type PieceReview,
  type ReviewFinding,
} from '@/lib/document-review';
import { FindingsList, MissingPieceDialog, ReviewBadge, ReviewDialog } from './review-parts';
import { ArchivePanel } from './archive-panel';

/** Who validates at each reading stage (and so must read the required pieces). */
const VALIDATOR_OF: Partial<Record<ProjectStage, string>> = {
  EXAMEN_SM: 'SM',
  VALIDATION_CE: 'CE',
  VALIDATION_ESTIMATION_SB: 'SB',
};

/** For the read-only line: who may change documents at each stage (same table as DossierPolicy.cs). */
const EDITORS_BY_STAGE: Record<ProjectStage, string> = {
  ELABORATION: 'le ST',
  EXAMEN_SM: 'le SM',
  VALIDATION_CE: 'le CE',
  VALIDATION_ESTIMATION_SB: 'le SB',
  READY_FOR_PUBLICATION: 'le SM',
  TENDERING: 'le SM',
  AWARDING: 'le SM',
  CONTRACTING: 'le SM (et le ST ou le SB pour leur part du marché)',
  EXECUTION: 'le ST',
  RECEPTION: 'le ST',
  LIQUIDATION: 'le ST, le SM, le SOR ou le TP selon l’avancement',
  CLOSED: 'le ST',
};

/** Past contractualisation the dossier is archived and read-only for everyone (DossierPolicy.IsFrozenStage). */
const FROZEN_STAGES: ProjectStage[] = ['EXECUTION', 'RECEPTION', 'LIQUIDATION', 'CLOSED'];

/** A file is a line of its piece, not a grey box inside the piece's box (a failed one keeps its red fill). */
const FLAT_ROW = 'bg-transparent px-0 py-2';

/** From this many documents on, a search field helps find one (fewer fit on a screen and are found by eye). */
const SEARCH_FROM = 6;

export function DocumentsSection({
  project,
  user,
  canEdit,
  title = 'Documents du DAO',
  onDocumentsChange,
}: EditableDaoDocumentsProps) {
  const params = useParams<{ id: string }>();
  const projectId: string = project?.id || params?.id || '';
  const stage = (project?.dao?.stage ?? project?.stage ?? 'ELABORATION') as ProjectStage;
  const role: string = user?.role ?? '';
  const { toast } = useToast();
  const setDocsInStore = useDocumentStore(state => state.setDocuments);
  const { documents, pending, load, reload, upload, retry, dismiss, replace, update, remove, history } =
    useDaoDocuments(projectId, user?.fullName);
  const { isConsulted, markAsConsulted, loaded: readsLoaded } = useDocumentConsultation(projectId);
  const { reviews, loading: reviewsLoading, decide, reportMissing, answer } = useDaoReviews(projectId);
  // the list, the reads and the reviews arrive separately: the rows, counts and « Lu » / decision badges wait for all
  // three, or they showed « 0 sur N lus » and « Commencer la lecture » and then changed under the user
  const view: typeof load = load === 'ready' && (!readsLoaded || reviewsLoading) ? 'loading' : load;
  /** The reviewer of this stage (document versions, step 5): decides on each piece's current version. */
  const reviewer = !!reviews?.reviewStage && reviews.reviewerRole === role;
  const reviewOf = (doc: DossierDocument): PieceReview | undefined =>
    reviews?.documents.find(d => d.documentId === doc.id);
  const archived = FROZEN_STAGES.includes(stage);

  const editable = canEdit && role !== 'Consultant';
  const reader = READING_STAGES.includes(stage) && VALIDATOR_OF[stage] === role;
  const assembling = editable && stage === 'ELABORATION';

  // keep the page (gating in the views) and the shared store in step, as the v1 component did
  React.useEffect(() => {
    if (load !== 'ready') return;
    onDocumentsChange?.(documents);
    if (projectId) setDocsInStore(projectId, documents);
  }, [documents, load, onDocumentsChange, projectId, setDocsInStore]);

  const fileInput = React.useRef<HTMLInputElement>(null);
  const picking = React.useRef<{ category?: DocumentCategory; replace?: DossierDocument } | null>(null);
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const [preview, setPreview] = React.useState<DossierDocument | null>(null);
  const [editing, setEditing] = React.useState<DossierDocument | null>(null);
  const [deleting, setDeleting] = React.useState<DossierDocument | null>(null);
  const [historyOf, setHistoryOf] = React.useState<DossierDocument | null>(null);
  const [reviewing, setReviewing] = React.useState<DossierDocument | null>(null);
  const [missingFor, setMissingFor] = React.useState<DossierPiece | null>(null);
  /** Where the files being dragged would land: a piece, or the section (filed from their names). */
  const [dropOn, setDropOn] = React.useState<DocumentCategory | 'section' | null>(null);
  const [replacing, setReplacing] = React.useState<Record<string, { progress: number; error?: string }>>({});
  const [downloading, setDownloading] = React.useState<Record<string, boolean>>({});
  const [announce, setAnnounce] = React.useState('');

  const byPiece = (piece: DossierPiece) => documents.filter(d => d.category === piece.category);
  const pendingFor = (piece: DossierPiece) => pending.filter(p => p.category === piece.category);
  const required = DOSSIER_PIECES.filter(p => p.requiredToSubmit);
  const missing = required.filter(p => byPiece(p).length === 0);
  const toRead = documents.filter(d => pieceOf(d.category).mustRead && d.uploadedBy !== user?.id);
  const unread = toRead.filter(d => !isConsulted(d.id));
  const others = DOSSIER_PIECES.filter(
    p =>
      !p.requiredToSubmit &&
      (byPiece(p).length > 0 || pendingFor(p).length > 0 || (editable && (p.category === 'Autre' || expectedNow(p))))
  );
  function expectedNow(piece: DossierPiece) {
    return piece.expectedAt?.includes(stage) ?? false;
  }

  // Search: by file name, label, piece and uploader, with the app's one search rule (accents and case ignored)
  const [query, setQuery] = React.useState('');
  const words = searchWords(query);
  const searching = words.length > 0;
  const showSearch = documents.length >= SEARCH_FROM || searching;
  const matches = (d: DossierDocument) =>
    matchesSearch(words, [d.name, d.description, pieceOf(d.category).label, d.uploaderName]);
  const shownIn = (piece: DossierPiece) => (searching ? byPiece(piece).filter(matches) : byPiece(piece));
  const shownRequired = searching ? required.filter(p => shownIn(p).length > 0) : required;
  const shownOthers = searching ? others.filter(p => shownIn(p).length > 0) : others;
  const found = searching ? documents.filter(matches).length : documents.length;

  /** The first required piece still to read, in the order the rows are shown: where "Lire" starts. */
  const nextUnread = [...required, ...others].flatMap(byPiece).find(d => unread.some(u => u.id === d.id));

  const canManage = (d: DossierDocument) =>
    editable && (d.uploadedBy === user?.id || role === 'Admin' || (role === 'SM' && d.uploaderActive === false));

  const pick = (target: { category?: DocumentCategory; replace?: DossierDocument }) => {
    picking.current = target;
    if (!fileInput.current) return;
    fileInput.current.multiple = !target.replace; // one file replaces one file
    fileInput.current.click();
  };

  /** Drag-and-drop of files from the desktop, for whoever may add documents. Other drags are left alone. */
  const dropHandlers = (target: DocumentCategory | 'section') => {
    if (!editable || load !== 'ready') return {};
    const carriesFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes('Files');
    return {
      onDragOver: (e: React.DragEvent) => {
        if (!carriesFiles(e)) return;
        e.preventDefault();
        e.stopPropagation(); // the piece under the pointer wins over the section around it
        setDropOn(target);
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropOn(null);
      },
      onDrop: (e: React.DragEvent) => {
        setDropOn(null);
        // an empty piece's own drop zone (inside the row) has already taken the files
        if (e.defaultPrevented || !carriesFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        void onFiles(Array.from(e.dataTransfer.files), target === 'section' ? {} : { category: target });
      },
    };
  };

  const onFiles = async (files: File[], target: typeof picking.current) => {
    if (files.length === 0 || !target) return;
    if (target.replace) {
      const doc = target.replace;
      setReplacing(r => ({ ...r, [doc.id]: { progress: 0 } }));
      const error = await replace(doc, files[0], progress => setReplacing(r => ({ ...r, [doc.id]: { progress } })));
      setReplacing(r => {
        const next = { ...r };
        if (error) next[doc.id] = { progress: 0, error };
        else delete next[doc.id];
        return next;
      });
      if (!error) setAnnounce(`${doc.name} remplacé par ${files[0].name}.`); // the format, and so the name, may change
      return;
    }
    // One document per piece (holdsOneDocument): a file for a piece that has its document is a new version of it
    const fresh: File[] = [];
    const versions: { doc: DossierDocument; file: File }[] = [];
    const refused: string[] = [];
    const claimed = new Set<DocumentCategory>();
    const categoryOf = (file: File) => target.category ?? guessCategory(file.name);
    for (const file of files) {
      const category = categoryOf(file);
      if (!holdsOneDocument(category)) {
        fresh.push(file);
        continue;
      }
      const existing = documents.find(d => d.category === category);
      if (claimed.has(category) || (!existing && pending.some(p => p.category === category))) {
        refused.push(file.name);
        continue;
      }
      claimed.add(category);
      if (existing) versions.push({ doc: existing, file });
      else fresh.push(file);
    }
    if (refused.length > 0)
      toast({
        title: refused.length > 1 ? 'Fichiers non ajoutés' : 'Fichier non ajouté',
        description: `${refused.join(', ')} : chaque pièce est un seul document. Déposez une nouvelle version une fois le premier fichier enregistré.`,
      });
    for (const { doc, file } of versions) {
      if (!canManage(doc)) {
        fail(
          `« ${pieceOf(doc.category).label} » a déjà son document. Seul ${doc.uploaderName ?? 'l’auteur du fichier'}, qui l’a déposé, peut en déposer une nouvelle version.`
        );
        continue;
      }
      void onFiles([file], { replace: doc });
    }
    const items = fresh.length > 0 ? upload(fresh, categoryOf) : [];
    if (!target.category && items.length + versions.length > 0) {
      // filed from the name: say where, so a wrong guess is seen and fixed right away
      const where = [
        ...items.map(i => `${i.file.name} → ${pieceOf(i.category).label}`),
        ...versions.map(v => `${v.file.name} → ${pieceOf(v.doc.category).label} (nouvelle version)`),
      ].join(' ; ');
      setAnnounce(`Classement : ${where}.`);
      toast({
        title:
          items.length + versions.length > 1 ? `${items.length + versions.length} fichiers classés` : 'Fichier classé',
        description: `${where}. Pour corriger, menu ⋯ du document puis « Renommer ou changer de pièce ».`,
      });
    }
    if (files.some(f => isLegacy(kindOf(f.name))))
      toast({
        title: 'Ancien format',
        description:
          'Les fichiers .doc et .xls ne s’affichent pas dans la page : les validateurs devront les télécharger.',
      });
  };

  /** Records a required read; resolves to whether the server has it (undefined: nothing to record). */
  const onPreviewRead =
    (doc: DossierDocument, { inDialog = false } = {}) =>
    async (how: 'viewed' | 'downloaded'): Promise<boolean | undefined> => {
      if (!(reader && pieceOf(doc.category).mustRead && doc.uploadedBy !== user?.id) || isConsulted(doc.id))
        return undefined;
      const recorded = (await markAsConsulted(doc.id, how)) !== false;
      if (!recorded) {
        setAnnounce(`La lecture de ${doc.name} n’a pas été enregistrée.`);
        // the dialog shows it with its own retry; a download from the row has only this toast to say so
        if (!inDialog)
          fail(
            `La lecture de « ${doc.name} » n’a pas été enregistrée. Téléchargez-le ou ouvrez-le à nouveau pour réessayer.`
          );
      } else setAnnounce(`${doc.name} enregistré comme lu.`);
      return recorded;
    };

  /** Previous / next in the order the rows are shown (required pieces, then the others), to read them in turn. */
  const navigationFor = (doc: DossierDocument) => {
    const order = [...required, ...others].flatMap(byPiece);
    const i = order.findIndex(d => d.id === doc.id);
    if (i < 0) return undefined;
    const go = (j: number) => setPreview(order[j]);
    return {
      position: i + 1,
      total: order.length,
      onPrevious: i > 0 ? () => go(i - 1) : undefined,
      onNext: i < order.length - 1 ? () => go(i + 1) : undefined,
    };
  };

  const onAnswer = async (finding: ReviewFinding, text: string) => {
    const error = await answer(finding.id, text);
    if (!error) setAnnounce('Réponse enregistrée.');
    return error;
  };

  const fail = (message: string | null, title = 'Action impossible') =>
    message && toast({ variant: 'destructive', title, description: message });

  return (
    // Sits inside the DAO card like Lots and Marchés: a heading over one bordered list, no box of its own (a drag of
    // files over it still outlines it)
    <section
      aria-labelledby="dao-docs-title"
      className={cn('rounded-md', dropOn === 'section' && 'ring-2 ring-primary ring-offset-4 ring-offset-card')}
      data-testid="dao-documents-v2"
      {...dropHandlers('section')}
    >
      <input
        ref={fileInput}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={e => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = ''; // the same file can be picked again
          void onFiles(files, picking.current);
        }}
      />
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>

      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h3
            id="dao-docs-title"
            ref={headingRef}
            tabIndex={-1}
            className="text-base font-semibold leading-tight focus:outline-none"
          >
            {title}
          </h3>
          {view === 'ready' && (
            <Summary
              reader={reader}
              assembling={assembling}
              role={role}
              missing={missing}
              toRead={toRead.length}
              unread={unread.length}
              reviews={reviewer ? reviews : null}
              userId={user?.id}
              uploaders={new Map(documents.map(d => [d.id, d.uploadedBy ?? '']))}
              openPoints={submitBlockedByReviews(reviews, ', sous chaque pièce concernée')}
            />
          )}
        </div>
        {view === 'ready' && (nextUnread || editable) && (
          <div className="flex flex-wrap gap-2">
            {/* the validator's one job here: read the next required piece; the preview then goes on to the others */}
            {reader && nextUnread && (
              <Button
                size="sm"
                onClick={e => {
                  returnFocus.current = e.currentTarget;
                  setPreview(nextUnread);
                }}
              >
                <Eye /> {unread.length === toRead.length ? 'Commencer la lecture' : 'Reprendre la lecture'}
              </Button>
            )}
            {editable && (
              <Button variant="outline" size="sm" onClick={() => pick({})}>
                <Upload /> Ajouter des documents
              </Button>
            )}
          </div>
        )}
      </header>

      {!editable && view === 'ready' && (
        <p className="mt-3 flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-sm leading-5">
          {/* items-start + nudge: the icon stays on the first line when the sentence wraps */}
          <Lock className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />À l’étape{' '}
          {STAGE_DISPLAY_NAMES[stage] ?? stage}, seul {EDITORS_BY_STAGE[stage] ?? 'le responsable de l’étape'} peut
          modifier les documents.
        </p>
      )}

      {archived && <ArchivePanel projectId={projectId} role={role} className="mt-3" />}

      <div className="mt-3">
        {view === 'loading' && (
          <LoadingRegion label="Chargement des documents" className="space-y-2">
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </LoadingRegion>
        )}
        {view === 'error' && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex flex-wrap items-center gap-3">
              <span>
                <span className="block font-medium">Impossible de charger les documents.</span>
                Rien n’est considéré comme manquant tant qu’ils ne sont pas chargés.
              </span>
              <Button size="sm" variant="outline" onClick={() => void reload()}>
                <RefreshCw /> Réessayer
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {view === 'ready' && (
          <>
            {dropOn === 'section' && (
              <p className="mb-2 rounded-md bg-primary-subtle px-3 py-2 text-sm text-primary-text">
                Déposez ici : chaque fichier sera classé d’après son nom. Pour choisir la pièce, déposez-le sur elle.
              </p>
            )}
            {showSearch && (
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <div className="relative w-full sm:max-w-xs">
                  <Label htmlFor="dao-docs-search" className="sr-only">
                    Rechercher un document
                  </Label>
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <Input
                    id="dao-docs-search"
                    type="search"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    onKeyDown={e => {
                      if (e.key !== 'Escape' || !query) return;
                      e.preventDefault(); // inside a dialog-free page, Escape only clears the field
                      setQuery('');
                    }}
                    placeholder="Nom, pièce ou auteur…"
                    className="h-9 pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden"
                    aria-describedby="dao-docs-search-count"
                  />
                  {query && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="absolute right-0.5 top-1/2 h-8 w-8 -translate-y-1/2"
                      aria-label="Effacer la recherche"
                      onClick={() => setQuery('')}
                    >
                      <X />
                    </Button>
                  )}
                </div>
                <p id="dao-docs-search-count" className="text-sm text-muted-foreground" aria-live="polite">
                  {searching && `${found} sur ${documents.length} document${documents.length > 1 ? 's' : ''}`}
                </p>
              </div>
            )}
            {searching && found === 0 && (
              <div className="rounded-md border border-dashed px-3 py-6 text-center text-sm">
                <p className="font-medium">Aucun document ne correspond à « {query.trim()} ».</p>
                <Button variant="link" size="sm" className="mt-1" onClick={() => setQuery('')}>
                  Effacer la recherche
                </Button>
              </div>
            )}
            {shownRequired.length > 0 && (
              <>
                <h4 className="mb-2 text-xs font-semibold text-muted-foreground">
                  {reader ? 'À lire avant de valider' : 'Pièces requises'}
                </h4>
                <ul className="divide-y rounded-md border">
                  {shownRequired.map(piece => (
                    <React.Fragment key={piece.category}>{renderSlot(piece)}</React.Fragment>
                  ))}
                </ul>
              </>
            )}
            {shownOthers.length > 0 && (
              <div className={cn(shownRequired.length > 0 && 'mt-4')}>
                <h4 className="mb-2 text-xs font-semibold text-muted-foreground">Pièces complémentaires</h4>
                <ul className="divide-y rounded-md border">
                  {shownOthers.map(piece => (
                    <React.Fragment key={piece.category}>{renderSlot(piece)}</React.Fragment>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>

      <Dialog open={!!preview} onOpenChange={o => !o && setPreview(null)}>
        {preview && (
          <PreviewDialog
            doc={preview}
            readRequired={reader && pieceOf(preview.category).mustRead && preview.uploadedBy !== user?.id}
            onRead={onPreviewRead(preview, { inDialog: true })}
            onCloseAutoFocus={e => {
              e.preventDefault();
              // back to the row of the document last read (it may not be the one the dialog was opened from)
              const row = document.querySelector<HTMLElement>(`[data-preview-for="${CSS.escape(preview.id)}"]`);
              (row ?? returnFocus.current)?.focus();
            }}
            navigation={navigationFor(preview)}
          />
        )}
      </Dialog>

      <Dialog open={!!editing} onOpenChange={o => !o && setEditing(null)}>
        {editing && (
          <EditDialog
            doc={editing}
            onCancel={() => setEditing(null)}
            taken={DOSSIER_PIECES.filter(
              p => holdsOneDocument(p.category) && documents.some(d => d.category === p.category && d.id !== editing.id)
            ).map(p => p.category)}
            onSave={async change => {
              const error = await update(editing, change);
              if (error) return error;
              setAnnounce('Modifications enregistrées.');
              setEditing(null);
              return null;
            }}
            onCloseAutoFocus={e => {
              e.preventDefault();
              returnFocus.current?.focus();
            }}
          />
        )}
      </Dialog>

      <Dialog open={!!historyOf} onOpenChange={o => !o && setHistoryOf(null)}>
        {historyOf && (
          <HistoryDialog
            doc={historyOf}
            load={history}
            decisions={decisionsOf(reviews, historyOf.id)}
            onCloseAutoFocus={e => {
              e.preventDefault();
              returnFocus.current?.focus();
            }}
          />
        )}
      </Dialog>

      <Dialog open={!!reviewing} onOpenChange={o => !o && setReviewing(null)}>
        {reviewing && (
          <ReviewDialog
            docName={reviewing.name}
            version={reviewOf(reviewing)?.currentVersion ?? reviewing.fileVersion ?? 1}
            current={reviewOf(reviewing)?.state === 'pending' ? null : (reviewOf(reviewing)?.state as never)}
            onCancel={() => setReviewing(null)}
            onConfirm={async (decision, findings, note) => {
              const version = reviewOf(reviewing)?.currentVersion ?? reviewing.fileVersion ?? 1;
              const error = await decide(reviewing.id, version, decision, findings, note);
              if (error) return error;
              setAnnounce(`Décision enregistrée pour ${reviewing.name}.`);
              toast({ title: 'Décision enregistrée', description: reviewing.name });
              setReviewing(null);
              return null;
            }}
            onCloseAutoFocus={e => {
              e.preventDefault();
              returnFocus.current?.focus();
            }}
          />
        )}
      </Dialog>

      <Dialog open={!!missingFor} onOpenChange={o => !o && setMissingFor(null)}>
        {missingFor && (
          <MissingPieceDialog
            pieceLabel={missingFor.label}
            onCancel={() => setMissingFor(null)}
            onConfirm={async (text, reference) => {
              const error = await reportMissing(missingFor.backend, text, reference);
              if (error) return error;
              toast({ title: 'Pièce manquante signalée', description: missingFor.label });
              setMissingFor(null);
              return null;
            }}
            onCloseAutoFocus={e => {
              e.preventDefault();
              headingRef.current?.focus();
            }}
          />
        )}
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        {deleting && (
          <DeleteDialog
            doc={deleting}
            inactiveOwner={deleting.uploadedBy !== user?.id && role === 'SM' && deleting.uploaderActive === false}
            onCancel={() => setDeleting(null)}
            onConfirm={async reason => {
              const error = await remove(deleting, reason);
              if (error) return error;
              toast({ title: 'Document retiré du dossier', description: deleting.name });
              setDeleting(null);
              return null;
            }}
            onCloseAutoFocus={e => {
              e.preventDefault();
              headingRef.current?.focus();
            }}
          />
        )}
      </Dialog>
    </section>
  );

  // ---- rows: plain render functions over the section's state (not components: a component defined in here would be
  // a new type on every render, remounting the rows and losing focus) ----

  function renderSlot(piece: DossierPiece) {
    const docs = byPiece(piece); // the piece's status is about all its files, whatever the search shows
    const single = holdsOneDocument(piece.category);
    const shown = shownIn(piece);
    const uploads = searching ? [] : pendingFor(piece);
    const needsRead = reader && piece.mustRead;
    const readable = docs.filter(d => d.uploadedBy !== user?.id);
    const allRead = readable.every(d => isConsulted(d.id));
    let status: React.ReactNode = null;
    if (piece.requiredToSubmit) {
      if (needsRead && docs.length > 0)
        status = allRead ? (
          <StatusBadge tone="success">Lu</StatusBadge>
        ) : (
          <StatusBadge tone="pending">À lire</StatusBadge>
        );
      else
        status =
          docs.length > 0 ? (
            <StatusBadge tone="success">Fourni</StatusBadge>
          ) : (
            <StatusBadge tone="danger" icon={CircleDashed}>
              Manquant
            </StatusBadge>
          );
    }
    const expected = !piece.requiredToSubmit && expectedNow(piece) && docs.length === 0;
    const missingOpen = (reviews?.missing ?? []).filter(f => f.missingCategory === piece.backend && !f.response);
    const dropZone = editable && docs.length === 0 && uploads.length === 0 && (piece.requiredToSubmit || expected);
    if (expected && editable) status = <StatusBadge tone="info">Attendu à cette étape</StatusBadge>;
    return (
      <li
        className={cn('px-3 py-2', dropOn === piece.category && 'bg-primary-subtle ring-2 ring-inset ring-primary')}
        data-piece={piece.backend}
        {...dropHandlers(piece.category)}
      >
        <div className="flex min-h-8 items-start justify-between gap-x-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pt-1">
            <span className="text-sm font-medium">
              {piece.label}
              {docs.length > 1 && (
                <span className="ml-1 font-normal text-muted-foreground">
                  ({searching && shown.length !== docs.length ? `${shown.length} sur ${docs.length}` : docs.length})
                </span>
              )}
            </span>
            {status}
            {dropOn === piece.category && (
              <span className="text-sm font-medium text-primary-text">Déposer ici : {piece.label}</span>
            )}
          </div>
          {editable && !dropZone && !searching && !(single && (docs.length > 0 || uploads.length > 0)) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 shrink-0 px-2 text-primary-text"
              onClick={() => pick({ category: piece.category })}
              aria-label={`Ajouter un fichier : ${piece.label}`}
            >
              <Plus /> <span className="hidden sm:inline">Ajouter un fichier</span>
            </Button>
          )}
          {/* a piece is one document: once it has one, a new file is its next version (shown to who may replace it) */}
          {editable && !searching && single && docs.length > 0 && uploads.length === 0 && canManage(docs[0]) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 shrink-0 px-2 text-primary-text"
              disabled={!!replacing[docs[0].id] && !replacing[docs[0].id].error}
              onClick={() => pick({ replace: docs[0] })}
              aria-label={`Déposer une nouvelle version : ${piece.label}`}
            >
              <Upload /> <span className="hidden sm:inline">Nouvelle version</span>
            </Button>
          )}
          {reviewer && docs.length === 0 && missingOpen.length === 0 && piece.category !== 'Autre' && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 shrink-0 px-2"
              onClick={() => setMissingFor(piece)}
              aria-label={`Signaler comme manquante : ${piece.label}`}
            >
              <Flag /> <span className="hidden sm:inline">Signaler comme manquante</span>
            </Button>
          )}
        </div>
        <FindingsList
          findings={missingOpen}
          answerable={() => editable && docs.length > 0}
          waitingFor={() => (editable ? 'Ajoutez la pièce, puis répondez.' : null)}
          onAnswer={onAnswer}
        />

        {docs.length === 0 &&
          uploads.length === 0 &&
          (dropZone ? (
            <FileDropZone
              className="mt-2"
              label={piece.addLabel}
              onFiles={files => void onFiles(files, { category: piece.category })}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {piece.requiredToSubmit ? 'Pas encore fourni.' : 'Aucun document.'}
            </p>
          ))}

        {(shown.length > 0 || uploads.length > 0) && (
          <FileRowList className="mt-1 space-y-0">
            {shown.map(doc => (
              <React.Fragment key={doc.id}>
                {renderFile(doc, needsRead && doc.uploadedBy !== user?.id, docs.length === 1)}
              </React.Fragment>
            ))}
            {uploads.map(u => (
              <React.Fragment key={u.key}>{renderUpload(u)}</React.Fragment>
            ))}
          </FileRowList>
        )}
      </li>
    );
  }

  /** `alone`: the piece's only file, whose « Lu » the piece's badge already shows */
  function renderFile(doc: DossierDocument, mustRead: boolean, alone = false) {
    const read = isConsulted(doc.id);
    const busy = replacing[doc.id];
    const manage = canManage(doc);
    const override = manage && doc.uploadedBy !== user?.id && role === 'SM' && doc.uploaderActive === false;
    const review = reviewOf(doc);
    // the reviewer decides on a version they read and did not upload (the server checks both)
    const canDecide = reviewer && !!review?.reviewedHere && doc.uploadedBy !== user?.id && read;
    const points = openFindingsOf(reviews, doc.id);
    const open = (e: React.MouseEvent<HTMLButtonElement>) => {
      returnFocus.current = e.currentTarget;
      setPreview(doc);
    };
    return (
      <FileRow
        name={doc.name}
        size={doc.size}
        mime={doc.type}
        prefix={doc.description}
        error={busy?.error}
        // the whole row opens the preview, like its button
        className={cn(!busy?.error && FLAT_ROW, ROW_TARGET)}
        progress={busy && !busy.error ? busy.progress : undefined}
        progressLabel="Remplacement…"
        meta={
          // what changed last, then who: the version matters more than the author when deciding what to (re)read
          <>
            {(doc.fileVersion ?? 1) > 1 ? (
              <>
                {' · '}
                <span className="font-medium text-foreground">Version {doc.fileVersion}</span>
                {doc.updatedAt && `, remplacée le ${formatDate(doc.updatedAt)}`}
              </>
            ) : (
              doc.updatedAt && ` · ${formatDate(doc.updatedAt)}`
            )}
            {doc.uploadedBy && doc.uploadedBy === user?.id
              ? ' · déposé par vous'
              : doc.uploaderName && ` · ${doc.uploaderName}`}
            {doc.uploaderActive === false && <span className="font-medium text-warning-text"> (compte désactivé)</span>}
          </>
        }
        actions={
          <>
            {mustRead && !read ? (
              <Button
                size="sm"
                variant="outline"
                className={cn(ROW_BUTTON, 'h-8 px-3')}
                onClick={open}
                aria-label={`Lire ${doc.name}`}
                data-preview-for={doc.id}
              >
                <Eye /> Lire
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className={cn(ROW_BUTTON, 'h-8 px-3')}
                onClick={open}
                aria-label={`Aperçu : ${doc.name}`}
                data-preview-for={doc.id}
              >
                <Eye /> Aperçu
              </Button>
            )}
            {canDecide && (
              <Button
                size="sm"
                variant="outline"
                className={cn(ROW_CONTROL, 'h-8 px-3')}
                onClick={e => {
                  returnFocus.current = e.currentTarget;
                  setReviewing(doc);
                }}
                aria-label={`${review?.state === 'pending' ? 'Décider' : 'Modifier la décision'} : ${doc.name}`}
              >
                <ClipboardCheck /> {review?.state === 'pending' ? 'Décider' : 'Modifier'}
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              className={cn(ROW_CONTROL, 'h-8 w-8')}
              title="Historique des versions"
              aria-label={`Historique de ${doc.name}`}
              onClick={e => {
                returnFocus.current = e.currentTarget;
                setHistoryOf(doc);
              }}
            >
              <History />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className={cn(ROW_CONTROL, 'h-8 w-8')}
              title="Télécharger"
              aria-label={`Télécharger ${doc.name}`}
              disabled={downloading[doc.id]}
              onClick={async () => {
                setDownloading(d => ({ ...d, [doc.id]: true }));
                try {
                  saveBlob(await fetchFile(doc), doc.name);
                  void onPreviewRead(doc)('downloaded'); // opened in Word or Excel: counts as read when it must
                } catch (e) {
                  fail(downloadFailureMessage(e, doc.name), 'Téléchargement impossible');
                } finally {
                  setDownloading(d => ({ ...d, [doc.id]: false }));
                }
              }}
            >
              {downloading[doc.id] ? <Loader2 className="animate-spin" /> : <Download />}
            </Button>
            {manage && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon"
                    variant="ghost"
                    className={cn(ROW_CONTROL, 'h-8 w-8')}
                    title="Autres actions"
                    aria-label={`Autres actions : ${doc.name}`}
                  >
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel className="max-w-56 truncate text-xs font-normal text-muted-foreground">
                    {doc.name}
                  </DropdownMenuLabel>
                  <DropdownMenuItem
                    onSelect={() => {
                      returnFocus.current = document.activeElement as HTMLElement;
                      setEditing(doc);
                    }}
                  >
                    Renommer ou changer de pièce…
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => pick({ replace: doc })}>
                    Déposer une nouvelle version…
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(doc)}>
                    Retirer du dossier…
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      >
        {(review?.state || (mustRead && read && !alone)) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {mustRead && read && !alone && <StatusBadge tone="success">Lu</StatusBadge>}
            {review?.state && <ReviewBadge state={review.state} />}
            {review?.decidedBy && (
              <span className="text-xs text-muted-foreground">
                {review.decidedBy}
                {review.decidedAt && `, ${formatDate(review.decidedAt)}`}
              </span>
            )}
          </div>
        )}
        {!review?.state && review?.lastDecision && (
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            Dernière décision (
            {STAGE_DISPLAY_NAMES[review.lastDecision.stage as ProjectStage] ?? review.lastDecision.stage}) :
            <ReviewBadge state={review.lastDecision.decision} />
          </p>
        )}
        <div className={cn(ROW_CONTROL, 'cursor-auto')}>
          <FindingsList
            findings={points}
            answerable={f => editable && (doc.fileVersion ?? 1) > (f.version ?? 0)}
            // the server lets only the uploader (or an administrator, or the SM for a deactivated account) replace a file
            waitingFor={() =>
              !editable
                ? null
                : manage
                  ? 'Déposez une nouvelle version de la pièce, puis répondez.'
                  : `Seul ${doc.uploaderName ?? 'l’auteur du fichier'}, qui a déposé ce fichier, peut en déposer une nouvelle version.`
            }
            actionFor={() =>
              manage && !busy ? (
                <Button size="sm" variant="outline" className="h-8" onClick={() => pick({ replace: doc })}>
                  <Upload /> Déposer une nouvelle version
                </Button>
              ) : null
            }
            onAnswer={onAnswer}
          />
        </div>
        {mustRead && !read && (doc.fileVersion ?? 1) > 1 && (
          <p className="mt-1 text-xs font-medium text-warning-text">Nouvelle version du fichier : à lire.</p>
        )}
        {override && (
          <p className="mt-1 text-xs text-muted-foreground">
            En tant que SM, vous pouvez remplacer ou reclasser ce fichier. L’action est journalisée.
          </p>
        )}
      </FileRow>
    );
  }

  function renderUpload(item: PendingUpload) {
    return (
      <FileRow
        name={item.file.name}
        size={item.file.size}
        mime={item.file.type}
        progress={item.progress}
        error={item.error && `Échec : ${item.error}`}
        className={item.error ? undefined : FLAT_ROW}
        actions={
          item.error && (
            <>
              <Button size="sm" variant="outline" className="h-8 px-3" onClick={() => retry(item)}>
                <RefreshCw /> Réessayer
              </Button>
              <Button size="sm" variant="ghost" className="h-8 px-3" onClick={() => dismiss(item.key)}>
                Retirer
              </Button>
            </>
          )
        }
      />
    );
  }
}

function Summary({
  reader,
  assembling,
  role,
  missing,
  toRead,
  unread,
  reviews,
  userId,
  uploaders,
  openPoints,
}: {
  reader: boolean;
  assembling: boolean;
  role: string;
  missing: DossierPiece[];
  toRead: number;
  unread: number;
  /** the reviewer's view of the dossier's reviews (null: not the reviewer) */
  reviews?: DossierReviews | null;
  userId?: string;
  uploaders?: Map<string, string>;
  /** for the editor: the validators' points still to answer before resubmitting */
  openPoints?: string | null;
}) {
  if (reviews) {
    const mine = reviews.documents.filter(d => d.requiredHere && (!userId || uploaders?.get(d.documentId) !== userId));
    const decided = mine.filter(d => d.state && d.state !== 'pending');
    const rejected = reviews.documents.filter(d => d.reviewedHere && d.state === 'rejected').length;
    return (
      <div className="mt-1 space-y-1 text-sm leading-5">
        <p className="font-medium">
          {decided.length} sur {mine.length} pièces examinées · {toRead - unread} sur {toRead} lues
        </p>
        <Meter value={decided.length} max={mine.length} />
        <p className="text-muted-foreground">
          {rejected > 0
            ? 'Une pièce au moins est non conforme : renvoyez le dossier pour correction depuis l’onglet Action.'
            : unread > 0
              ? 'Lisez chaque pièce, puis rendez votre décision : conforme, avec réserves ou non conforme.'
              : decided.length < mine.length
                ? 'Rendez une décision sur chaque pièce lue (bouton « Décider »).'
                : 'Toutes les pièces sont examinées. Vous pouvez décider depuis l’onglet Action.'}
        </p>
      </div>
    );
  }
  if (reader && toRead === 0) {
    return (
      <p className="mt-1 text-sm leading-5 text-muted-foreground">
        Aucun document requis à lire : les pièces présentes ont été déposées par vous ou manquent encore.
      </p>
    );
  }
  if (reader) {
    return (
      <div className="mt-1 space-y-1 text-sm leading-5">
        <p className="font-medium">
          {toRead - unread} sur {toRead} documents lus
        </p>
        <Meter value={toRead - unread} max={toRead} />
        <p className="text-muted-foreground">
          {unread === 0
            ? 'Vous avez lu tous les documents requis. Vous pouvez valider depuis l’onglet Action.'
            : `Ouvrez chaque document pour l’enregistrer comme lu. La validation reste bloquée tant qu’il en reste ${unread}.`}
        </p>
      </div>
    );
  }
  // the slots' Fourni / Manquant badges already give the count: only the author assembling the dossier gets a sentence
  if (!assembling) return null;
  if (openPoints) return <p className="mt-1 text-sm font-medium leading-5 text-warning-text">{openPoints}</p>;
  return (
    <p className="mt-1 text-sm leading-5 text-muted-foreground">
      {missing.length === 0
        ? role === 'ST'
          ? 'Le dossier est complet. Vous pouvez le soumettre depuis l’onglet Action.'
          : 'Toutes les pièces requises sont fournies.'
        : `Manque : ${missing.map(m => m.label).join(', ')}. Le DAO ne peut pas être soumis avant.`}
    </p>
  );
}

const INVALID_NAME = /[\\/:*?"<>|]/;

/** "CPS final.docx" → base "CPS final", ext ".docx" (no extension: ext ""). */
export function splitName(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1 || name.length - dot > 6) return { base: name, ext: '' };
  return { base: name.slice(0, dot), ext: name.slice(dot) };
}

function EditDialog({
  doc,
  taken = [],
  onCancel,
  onSave,
  onCloseAutoFocus,
}: {
  doc: DossierDocument;
  /** pieces that already have their one document: a file cannot be moved there */
  taken?: DocumentCategory[];
  onCancel: () => void;
  /** resolves to the server's refusal, or null once saved */
  onSave: (change: { name?: string; category?: DocumentCategory; description?: string }) => Promise<string | null>;
  onCloseAutoFocus: (e: Event) => void;
}) {
  // the extension is not editable: it is what lets the file be previewed and opened after download
  const { base, ext } = splitName(doc.name);
  const [name, setName] = React.useState(base);
  const [category, setCategory] = React.useState<DocumentCategory>(doc.category);
  const [description, setDescription] = React.useState(doc.description ?? '');
  const [saving, setSaving] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);
  const nameError = !name.trim()
    ? 'Indiquez un nom de fichier.'
    : INVALID_NAME.test(name)
      ? 'Le nom ne peut pas contenir les caractères \\ / : * ? " < > |'
      : (name.trim() + ext).length > 255
        ? 'Le nom est trop long (255 caractères au plus).'
        : null;
  // a forbidden character is said as it is typed; an empty name only once the user tries to save
  const shownNameError = nameError && (submitted || !!name.trim()) ? nameError : undefined;
  const moved = category !== doc.category;
  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <form
        noValidate
        onSubmit={async e => {
          e.preventDefault();
          setSubmitted(true);
          if (nameError) return;
          const nextName = name.trim() + ext;
          // only what changed: each save is an entry in the document's history
          const change: { name?: string; category?: DocumentCategory; description?: string } = {};
          if (nextName !== doc.name) change.name = nextName;
          if (moved) change.category = category;
          if (description.trim() !== (doc.description ?? '')) change.description = description.trim();
          if (Object.keys(change).length === 0) return onCancel();
          setSaving(true);
          setFailure(await onSave(change));
          setSaving(false);
        }}
        className="grid gap-4"
      >
        <DialogHeader>
          <DialogTitle>Renommer ou changer de pièce</DialogTitle>
          <DialogDescription>Les changements sont enregistrés dans l’historique du document.</DialogDescription>
        </DialogHeader>
        <FormField id="doc-name" label="Nom du fichier" required error={shownNameError}>
          {/* the extension sits beside the field: it is kept, whatever the name */}
          {control => (
            <div className="flex items-center gap-2">
              <Input
                {...control}
                aria-required
                value={name}
                onChange={e => (setName(e.target.value), setFailure(null))}
                maxLength={255}
              />
              {ext && <span className="shrink-0 text-sm text-muted-foreground">{ext}</span>}
            </div>
          )}
        </FormField>
        <FormField
          id="doc-piece"
          label="Pièce du dossier"
          hint={
            moved
              ? `Le fichier quittera « ${pieceOf(doc.category).label} ». S’il était examiné ou lu là, il devra l’être à nouveau.`
              : undefined
          }
        >
          {control => (
            <Select value={category} onValueChange={v => (setCategory(v as DocumentCategory), setFailure(null))}>
              <SelectTrigger {...control}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOSSIER_PIECES.map(p => (
                  <SelectItem key={p.category} value={p.category} disabled={taken.includes(p.category)}>
                    {p.label}
                    {taken.includes(p.category) && ' (déjà fournie)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField id="doc-label" label="Libellé (facultatif)" hint="Affiché avant le nom, ex. « Annexe 1 : plans ».">
          <Input
            value={description}
            maxLength={200}
            onChange={e => (setDescription(e.target.value), setFailure(null))}
          />
        </FormField>
        {failure && (
          <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <AlertCircle className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden /> {failure}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Enregistrer les modifications
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/**
 * Withdrawing a document (it is never deleted: document versions, step 2). It leaves the dossier, but its files, versions
 * and reading records stay in the archive, with the reason given here.
 */
function DeleteDialog({
  doc,
  inactiveOwner,
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  doc: DossierDocument;
  /** the SM withdraws the file of a deactivated account */
  inactiveOwner: boolean;
  onCancel: () => void;
  /** resolves to the server's refusal, or null once withdrawn */
  onConfirm: (reason: string) => Promise<string | null>;
  onCloseAutoFocus: (e: Event) => void;
}) {
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [touched, setTouched] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);
  const tooShort = reason.trim().length < 5;
  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={async e => {
          e.preventDefault();
          setTouched(true);
          if (tooShort) return;
          setBusy(true);
          setFailure(await onConfirm(reason.trim()));
          setBusy(false);
        }}
      >
        <DialogHeader>
          <DialogTitle className="break-words [overflow-wrap:anywhere]">
            Retirer « {doc.name} » du dossier ?
          </DialogTitle>
          <DialogDescription>
            Le document n’apparaîtra plus dans le dossier. Son fichier, ses versions et ses lectures restent conservés
            dans l’archive, avec votre nom et le motif.
            {inactiveOwner && ' Ce fichier a été déposé par un compte désactivé.'}
          </DialogDescription>
        </DialogHeader>
        <FormField
          id="delete-reason"
          label="Motif du retrait"
          required
          hint="5 caractères au moins. Ex. : fichier en double, mauvaise pièce."
          error={touched && tooShort ? 'Indiquez le motif (5 caractères au moins).' : undefined}
        >
          <Textarea value={reason} maxLength={1000} onChange={e => (setReason(e.target.value), setFailure(null))} />
        </FormField>
        {failure && (
          <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <AlertCircle className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden /> {failure}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" variant="destructive" loading={busy}>
            Retirer du dossier
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
