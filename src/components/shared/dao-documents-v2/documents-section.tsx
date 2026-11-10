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
  Download,
  Eye,
  Loader2,
  Lock,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingRegion } from '@/components/ui/loading-skeletons';
import { StatusBadge } from '@/components/ui/status-badge';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { useDocumentStore } from '@/stores/document-store';
import { DOSSIER_PIECES, READING_STAGES, guessCategory, pieceOf, type DossierPiece } from '@/lib/document-categories';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import type { DocumentCategory, ProjectStage } from '@/lib/types';
import type { EditableDaoDocumentsProps } from '../document-management/types';
import { cn } from '@/lib/utils';
import { useDaoDocuments, type DossierDocument, type PendingUpload } from './use-dao-documents';
import { PreviewDialog, fetchFile, saveBlob } from './preview-dialog';
import { HistoryDialog } from './history-dialog';
import { ACCEPT, formatDate, isLegacy, kindOf } from './file-kinds';
import { FileDropZone, FileRow, FileRowList } from '../file-upload';

/** Who validates at each reading stage (and so must read the required pieces). */
const VALIDATOR_OF: Partial<Record<ProjectStage, string>> = {
  VALIDATION_SM: 'SM',
  VALIDATION_CE: 'CE',
  VALIDATION_ESTIMATION_SB: 'SB',
};

/** For the read-only line: who may change documents at each stage (same table as DossierPolicy.cs). */
const EDITORS_BY_STAGE: Record<ProjectStage, string> = {
  ELABORATION: 'le ST',
  VALIDATION_SM: 'le SM',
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
  const { documents, pending, load, reload, upload, retry, dismiss, replace, update, remove, history } = useDaoDocuments(
    projectId,
    user?.fullName
  );
  const { isConsulted, markAsConsulted } = useDocumentConsultation(projectId);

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

  const onFiles = async (files: File[], target = picking.current) => {
    if (files.length === 0 || !target) return;
    if (fileInput.current) fileInput.current.value = '';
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
    const items = upload(files, file => target.category ?? guessCategory(file.name));
    const sameName = items.filter(i =>
      documents.some(d => d.category === i.category && d.name.toLowerCase() === i.file.name.toLowerCase())
    );
    if (sameName.length > 0)
      toast({
        title: 'Fichier déjà présent',
        description: `${sameName.map(i => i.file.name).join(', ')} existe déjà dans cette pièce. Pour ne garder qu’une version, supprimez l’ancien ou utilisez « Remplacer le fichier » dans le menu ⋯ du document.`,
      });
    if (!target.category) {
      // filed from the name: say where, so a wrong guess is seen and fixed right away
      const where = items.map(i => `${i.file.name} → ${pieceOf(i.category).label}`).join(' ; ');
      setAnnounce(`Classement : ${where}.`);
      toast({
        title: items.length > 1 ? `${items.length} fichiers classés` : 'Fichier classé',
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
      if (!(reader && pieceOf(doc.category).mustRead && doc.uploadedBy !== user?.id) || isConsulted(doc.id)) return undefined;
      const recorded = (await markAsConsulted(doc.id, how)) !== false;
      if (!recorded) {
        setAnnounce(`La lecture de ${doc.name} n’a pas été enregistrée.`);
        // the dialog shows it with its own retry; a download from the row has only this toast to say so
        if (!inDialog)
          fail(`La lecture de « ${doc.name} » n’a pas été enregistrée. Téléchargez-le ou ouvrez-le à nouveau pour réessayer.`);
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

  const fail = (message: string | null) =>
    message && toast({ variant: 'destructive', title: 'Action impossible', description: message });

  return (
    // Sits inside the DAO card: a bordered group, not a second raised card
    <section
      aria-labelledby="dao-docs-title"
      className={cn('rounded-lg border bg-card p-3 sm:p-4', dropOn === 'section' && 'border-primary')}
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
        onChange={e => void onFiles(Array.from(e.target.files ?? []))}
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
          {load === 'ready' && (
            <Summary
              reader={reader}
              assembling={assembling}
              role={role}
              required={required}
              missing={missing}
              toRead={toRead.length}
              unread={unread.length}
              total={documents.length}
            />
          )}
        </div>
        {editable && load === 'ready' && (
          <Button variant="outline" size="sm" onClick={() => pick({})}>
            <Upload /> Ajouter des documents
          </Button>
        )}
      </header>

      {!editable && load === 'ready' && (
        <p className="mt-3 flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-sm leading-5">
          {/* items-start + nudge: the icon stays on the first line when the sentence wraps */}
          <Lock className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />À l’étape{' '}
          {STAGE_DISPLAY_NAMES[stage] ?? stage}, seul {EDITORS_BY_STAGE[stage] ?? 'le responsable de l’étape'} peut
          modifier les documents.
        </p>
      )}

      <div className="mt-3">
        {load === 'loading' && (
          <LoadingRegion label="Chargement des documents" className="space-y-2">
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </LoadingRegion>
        )}
        {load === 'error' && (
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
        {load === 'ready' && (
          <>
            {dropOn === 'section' && (
              <p className="mb-2 rounded-md bg-primary-subtle px-3 py-2 text-sm text-primary-text">
                Déposez ici : chaque fichier sera classé d’après son nom. Pour choisir la pièce, déposez-le sur elle.
              </p>
            )}
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {reader ? 'À lire avant de valider' : 'Pièces requises'}
            </h4>
            <ul className="divide-y rounded-md border">
              {required.map(piece => (
                <React.Fragment key={piece.category}>{renderSlot(piece)}</React.Fragment>
              ))}
            </ul>
            {others.length > 0 && (
              <div className="mt-4">
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Autres documents
                </h4>
                <ul className="divide-y rounded-md border">
                  {others.map(piece => (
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
            onSave={async change => {
              const error = await update(editing, change);
              if (error) return fail(error);
              setAnnounce('Modifications enregistrées.');
              setEditing(null);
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
            onCloseAutoFocus={e => {
              e.preventDefault();
              returnFocus.current?.focus();
            }}
          />
        )}
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        {deleting && (
          <DeleteDialog
            doc={deleting}
            needsReason={deleting.uploadedBy !== user?.id && role === 'SM' && deleting.uploaderActive === false}
            onCancel={() => setDeleting(null)}
            onConfirm={async reason => {
              const error = await remove(deleting, reason);
              if (error) return fail(error);
              toast({ title: 'Document supprimé', description: deleting.name });
              setDeleting(null);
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
    const docs = byPiece(piece);
    const uploads = pendingFor(piece);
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
    const showLabel = piece.category !== 'Autre';
    const expected = !piece.requiredToSubmit && expectedNow(piece) && docs.length === 0;
    const dropZone = editable && docs.length === 0 && uploads.length === 0 && (piece.requiredToSubmit || expected);
    if (expected && editable) status = <StatusBadge tone="info">Attendu à cette étape</StatusBadge>;
    return (
      <li
        className={cn('px-3 py-2', dropOn === piece.category && 'bg-primary-subtle ring-2 ring-inset ring-primary')}
        data-piece={piece.backend}
        {...dropHandlers(piece.category)}
      >
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className={cn('text-sm font-medium', !showLabel && 'sr-only')}>
              {piece.label}
              {docs.length > 1 && <span className="ml-1 text-muted-foreground">({docs.length})</span>}
            </span>
            {status}
            {dropOn === piece.category && (
              <span className="text-sm font-medium text-primary-text">Déposer ici : {piece.label}</span>
            )}
          </div>
          {editable && !dropZone && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-primary"
              onClick={() => pick({ category: piece.category })}
              aria-label={`Ajouter un fichier : ${piece.label}`}
            >
              <Plus /> <span className="hidden sm:inline">Ajouter un fichier</span>
            </Button>
          )}
        </div>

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

        {(docs.length > 0 || uploads.length > 0) && (
          <FileRowList className="mt-2">
            {docs.map(doc => (
              <React.Fragment key={doc.id}>{renderFile(doc, needsRead && doc.uploadedBy !== user?.id)}</React.Fragment>
            ))}
            {uploads.map(u => (
              <React.Fragment key={u.key}>{renderUpload(u)}</React.Fragment>
            ))}
          </FileRowList>
        )}
      </li>
    );
  }

  function renderFile(doc: DossierDocument, mustRead: boolean) {
    const read = isConsulted(doc.id);
    const busy = replacing[doc.id];
    const manage = canManage(doc);
    const override = manage && doc.uploadedBy !== user?.id && role === 'SM' && doc.uploaderActive === false;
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
        progress={busy && !busy.error ? busy.progress : undefined}
        progressLabel="Remplacement…"
        meta={
          <>
            {doc.uploaderName && ` · ${doc.uploaderName}`}
            {doc.uploaderActive === false && <span className="font-medium text-warning-text"> (compte désactivé)</span>}
            {(doc.fileVersion ?? 1) > 1 ? (
              <>
                {' · '}
                <span className="font-medium text-foreground">Version {doc.fileVersion}</span>
                {doc.updatedAt && `, remplacée le ${formatDate(doc.updatedAt)}`}
              </>
            ) : (
              doc.updatedAt && ` · ${formatDate(doc.updatedAt)}`
            )}
            {' · '}
            <button
              type="button"
              className="rounded-sm font-medium text-primary-text underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Historique de ${doc.name}`}
              onClick={e => {
                returnFocus.current = e.currentTarget;
                setHistoryOf(doc);
              }}
            >
              Historique
            </button>
          </>
        }
        actions={
          <>
            {mustRead && !read ? (
              <Button size="sm" className="h-8 px-3" onClick={open} aria-label={`Lire ${doc.name}`} data-preview-for={doc.id}>
                <Eye /> Lire
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-3"
                onClick={open}
                aria-label={`Aperçu : ${doc.name}`}
                data-preview-for={doc.id}
              >
                <Eye /> <span className="hidden sm:inline">Aperçu</span>
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              title="Télécharger"
              aria-label={`Télécharger ${doc.name}`}
              disabled={downloading[doc.id]}
              onClick={async () => {
                setDownloading(d => ({ ...d, [doc.id]: true }));
                try {
                  saveBlob(await fetchFile(doc), doc.name);
                  void onPreviewRead(doc)('downloaded'); // opened in Word or Excel: counts as read when it must
                } catch {
                  fail('Le téléchargement a échoué.');
                } finally {
                  setDownloading(d => ({ ...d, [doc.id]: false }));
                }
              }}
            >
              {downloading[doc.id] ? <Loader2 className="animate-spin" /> : <Download />}
            </Button>
            {manage && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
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
                  <DropdownMenuItem onSelect={() => pick({ replace: doc })}>Remplacer le fichier…</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(doc)}>
                    Supprimer…
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      >
        {mustRead && read && <p className="mt-1 text-xs font-medium text-success">Lu</p>}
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
  required,
  missing,
  toRead,
  unread,
  total,
}: {
  reader: boolean;
  assembling: boolean;
  role: string;
  required: DossierPiece[];
  missing: DossierPiece[];
  toRead: number;
  unread: number;
  total: number;
}) {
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
        <p className="text-muted-foreground">
          {unread === 0
            ? 'Vous avez lu tous les documents requis. Vous pouvez valider depuis l’onglet Action.'
            : `Ouvrez chaque document pour l’enregistrer comme lu. La validation reste bloquée tant qu’il en reste ${unread}.`}
        </p>
      </div>
    );
  }
  const done = required.length - missing.length;
  return (
    <div className="mt-1 space-y-1 text-sm leading-5">
      <p className="font-medium">
        {done} sur {required.length} pièces requises · {total} document{total > 1 ? 's' : ''}
      </p>
      {assembling && (
        <p className="text-muted-foreground">
          {missing.length === 0
            ? role === 'ST'
              ? 'Le dossier est complet. Vous pouvez le soumettre depuis l’onglet Action.'
              : 'Toutes les pièces requises sont fournies.'
            : `Manque : ${missing.map(m => m.label).join(', ')}. Le DAO ne peut pas être soumis avant.`}
        </p>
      )}
    </div>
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
  onCancel,
  onSave,
  onCloseAutoFocus,
}: {
  doc: DossierDocument;
  onCancel: () => void;
  onSave: (change: { name?: string; category?: DocumentCategory; description?: string }) => Promise<unknown>;
  onCloseAutoFocus: (e: Event) => void;
}) {
  // the extension is not editable: it is what lets the file be previewed and opened after download
  const { base, ext } = splitName(doc.name);
  const [name, setName] = React.useState(base);
  const [category, setCategory] = React.useState<DocumentCategory>(doc.category);
  const [description, setDescription] = React.useState(doc.description ?? '');
  const [saving, setSaving] = React.useState(false);
  const nameError = INVALID_NAME.test(name)
    ? 'Le nom ne peut pas contenir les caractères \\ / : * ? " < > |'
    : (name.trim() + ext).length > 255
      ? 'Le nom est trop long (255 caractères au plus).'
      : null;
  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <form
        onSubmit={async e => {
          e.preventDefault();
          if (nameError) return;
          const nextName = name.trim() ? name.trim() + ext : doc.name;
          // only what changed: each save is an entry in the document's history
          const change: { name?: string; category?: DocumentCategory; description?: string } = {};
          if (nextName !== doc.name) change.name = nextName;
          if (category !== doc.category) change.category = category;
          if (description.trim() !== (doc.description ?? '')) change.description = description.trim();
          if (Object.keys(change).length === 0) return onCancel();
          setSaving(true);
          await onSave(change);
          setSaving(false);
        }}
        className="grid gap-4"
      >
        <DialogHeader>
          <DialogTitle>Renommer ou changer de pièce</DialogTitle>
          <DialogDescription>Les changements sont enregistrés dans l’historique du document.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="doc-name">Nom du fichier</Label>
          <div className="flex items-center gap-2">
            <Input
              id="doc-name"
              value={name}
              onChange={e => setName(e.target.value)}
              aria-invalid={!!nameError}
              aria-describedby={nameError ? 'doc-name-error' : undefined}
            />
            {ext && <span className="shrink-0 text-sm text-muted-foreground">{ext}</span>}
          </div>
          {nameError && (
            <p id="doc-name-error" className="text-sm text-destructive">
              {nameError}
            </p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="doc-piece">Pièce du dossier</Label>
          <Select value={category} onValueChange={v => setCategory(v as DocumentCategory)}>
            <SelectTrigger id="doc-piece">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DOSSIER_PIECES.map(p => (
                <SelectItem key={p.category} value={p.category}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="doc-label">Libellé (facultatif)</Label>
          <Input
            id="doc-label"
            placeholder="ex. Annexe 1 : plans"
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Annuler
          </Button>
          <Button type="submit" disabled={saving || !!nameError}>
            {saving && <Loader2 className="animate-spin" />} Enregistrer
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function DeleteDialog({
  doc,
  needsReason,
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  doc: DossierDocument;
  needsReason: boolean;
  onCancel: () => void;
  onConfirm: (reason?: string) => Promise<unknown>;
  onCloseAutoFocus: (e: Event) => void;
}) {
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const blocked = needsReason && reason.trim().length < 5;
  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <DialogHeader>
        <DialogTitle className="break-words [overflow-wrap:anywhere]">Supprimer « {doc.name} » ?</DialogTitle>
        <DialogDescription>
          Le fichier est retiré du dossier. La suppression est enregistrée avec votre nom.
          {needsReason && ' Ce fichier a été déposé par un compte désactivé : indiquez le motif.'}
        </DialogDescription>
      </DialogHeader>
      {needsReason && (
        <div className="grid gap-2">
          <Label htmlFor="delete-reason">Motif (obligatoire)</Label>
          <Textarea id="delete-reason" value={reason} onChange={e => setReason(e.target.value)} />
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Annuler
        </Button>
        <Button
          variant="destructive"
          disabled={blocked || busy}
          onClick={async () => {
            setBusy(true);
            await onConfirm(needsReason ? reason.trim() : undefined);
            setBusy(false);
          }}
        >
          {busy && <Loader2 className="animate-spin" />} Supprimer
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
