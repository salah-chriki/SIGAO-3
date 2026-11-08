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
  FileSpreadsheet,
  FileText,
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
import { StatusBadge } from '@/components/ui/status-badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
import { ACCEPT, KIND_LABEL, formatDate, formatSize, isLegacy, kindOf } from './file-kinds';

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

export function DocumentsSection({ project, user, canEdit, title = 'Documents du DAO', onDocumentsChange }: EditableDaoDocumentsProps) {
  const params = useParams<{ id: string }>();
  const projectId: string = project?.id || params?.id || '';
  const stage = (project?.dao?.stage ?? project?.stage ?? 'ELABORATION') as ProjectStage;
  const role: string = user?.role ?? '';
  const { toast } = useToast();
  const setDocsInStore = useDocumentStore(state => state.setDocuments);
  const { documents, pending, load, reload, upload, retry, dismiss, replace, update, remove } = useDaoDocuments(projectId, user?.fullName);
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
  const [replacing, setReplacing] = React.useState<Record<string, { progress: number; error?: string }>>({});
  const [announce, setAnnounce] = React.useState('');

  const byPiece = (piece: DossierPiece) => documents.filter(d => d.category === piece.category);
  const pendingFor = (piece: DossierPiece) => pending.filter(p => p.category === piece.category);
  const required = DOSSIER_PIECES.filter(p => p.requiredToSubmit);
  const missing = required.filter(p => byPiece(p).length === 0);
  const toRead = documents.filter(d => pieceOf(d.category).mustRead && d.uploadedBy !== user?.id);
  const unread = toRead.filter(d => !isConsulted(d.id));
  const others = DOSSIER_PIECES.filter(p => !p.requiredToSubmit && (byPiece(p).length > 0 || pendingFor(p).length > 0 || (editable && p.category === 'Autre')));

  const canManage = (d: DossierDocument) => editable && (d.uploadedBy === user?.id || role === 'Admin' || (role === 'SM' && d.uploaderActive === false));

  const pick = (target: { category?: DocumentCategory; replace?: DossierDocument }) => {
    picking.current = target;
    fileInput.current?.click();
  };

  const onFiles = async (list: FileList | null) => {
    const target = picking.current;
    if (!list || list.length === 0 || !target) return;
    const files = Array.from(list);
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
      if (!error) setAnnounce(`${doc.name} remplacé.`);
      return;
    }
    upload(files, file => target.category ?? guessCategory(file.name));
    if (files.some(f => isLegacy(kindOf(f.name))))
      toast({
        title: 'Ancien format',
        description: 'Les fichiers .doc et .xls ne s’affichent pas dans la page : les validateurs devront les télécharger.',
      });
  };

  const onPreviewRead = (doc: DossierDocument) => (how: 'viewed' | 'downloaded') => {
    if (reader && pieceOf(doc.category).mustRead && doc.uploadedBy !== user?.id && !isConsulted(doc.id)) {
      void markAsConsulted(doc.id, how);
      setAnnounce(`${doc.name} enregistré comme lu.`);
    }
  };

  const fail = (message: string | null) => message && toast({ variant: 'destructive', title: 'Action impossible', description: message });

  return (
    // Sits inside the DAO card: a bordered group, not a second raised card
    <section aria-labelledby="dao-docs-title" className="rounded-lg border bg-card p-3 sm:p-4" data-testid="dao-documents-v2">
      <input
        ref={fileInput}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={e => void onFiles(e.target.files)}
      />
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>

      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h3 id="dao-docs-title" ref={headingRef} tabIndex={-1} className="text-base font-semibold leading-tight focus:outline-none">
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
        <p className="mt-2.5 flex items-start gap-2 rounded-md bg-muted px-2.5 py-1.5 text-[13px] leading-5">
          {/* items-start + nudge: the icon stays on the first line when the sentence wraps */}
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          À l’étape {STAGE_DISPLAY_NAMES[stage] ?? stage}, seul {EDITORS_BY_STAGE[stage] ?? 'le responsable de l’étape'} peut modifier les
          documents.
        </p>
      )}

      <div className="mt-3">
        {load === 'loading' && (
          <div className="space-y-1.5" role="status" aria-busy="true" aria-label="Chargement des documents">
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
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
            <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {reader ? 'À lire avant de valider' : 'Pièces requises'}
            </h4>
            <ul className="divide-y rounded-md border">
              {required.map(piece => (
                <React.Fragment key={piece.category}>{renderSlot(piece)}</React.Fragment>
              ))}
            </ul>
            {others.length > 0 && (
              <div className="mt-4">
                <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Autres documents</h4>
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
            onRead={onPreviewRead(preview)}
            onCloseAutoFocus={e => {
              e.preventDefault();
              returnFocus.current?.focus();
            }}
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
        status = allRead ? <StatusBadge tone="success">Lu</StatusBadge> : <StatusBadge tone="pending">À lire</StatusBadge>;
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
    return (
      <li className="px-3 py-2">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className={cn('text-sm font-medium', !showLabel && 'sr-only')}>
              {piece.label}
              {docs.length > 1 && <span className="ml-1 text-muted-foreground">({docs.length})</span>}
            </span>
            {status}
          </div>
          {editable && (docs.length > 0 || uploads.length > 0 || !piece.requiredToSubmit) && (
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
          (editable && piece.requiredToSubmit ? (
            <button
              onClick={() => pick({ category: piece.category })}
              className="mt-1.5 flex min-h-10 w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-md border border-dashed border-input px-3 py-2 text-sm font-medium text-primary transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Upload className="h-4 w-4" aria-hidden /> {piece.addLabel}
              <span className="hidden font-normal text-muted-foreground sm:inline">· PDF, Word ou Excel · 10 Mo max</span>
            </button>
          ) : (
            <p className="text-[13px] text-muted-foreground">{piece.requiredToSubmit ? 'Pas encore fourni.' : 'Aucun document.'}</p>
          ))}

        {(docs.length > 0 || uploads.length > 0) && (
          <ul className="mt-1.5 space-y-1">
            {docs.map(doc => (
              <React.Fragment key={doc.id}>{renderFile(doc, needsRead && doc.uploadedBy !== user?.id)}</React.Fragment>
            ))}
            {uploads.map(u => (
              <React.Fragment key={u.key}>{renderUpload(u)}</React.Fragment>
            ))}
          </ul>
        )}
      </li>
    );
  }

  function renderFile(doc: DossierDocument, mustRead: boolean) {
    const kind = kindOf(doc.name, doc.type);
    const Icon = kind.includes('excel') ? FileSpreadsheet : FileText;
    const read = isConsulted(doc.id);
    const busy = replacing[doc.id];
    const manage = canManage(doc);
    const override = manage && doc.uploadedBy !== user?.id && role === 'SM' && doc.uploaderActive === false;
    const open = (e: React.MouseEvent<HTMLButtonElement>) => {
      returnFocus.current = e.currentTarget;
      setPreview(doc);
    };
    return (
      <li className={cn('flex flex-col gap-1.5 rounded-md bg-muted/40 px-2 py-1.5 sm:flex-row sm:items-center sm:gap-3', busy?.error && 'bg-destructive/5')}>
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <p className="break-words text-[13px] font-medium leading-5 [overflow-wrap:anywhere]">
              {doc.description && <span className="text-muted-foreground">{doc.description} · </span>}
              {doc.name}
            </p>
            <p className="text-xs leading-4 text-muted-foreground">
              {KIND_LABEL[kind]} · {formatSize(doc.size)}
              {doc.uploaderName && ` · ${doc.uploaderName}`}
              {doc.uploaderActive === false && <span className="font-medium text-warning-text"> (compte désactivé)</span>}
              {doc.updatedAt && ` · ${formatDate(doc.updatedAt)}`}
            </p>
            {mustRead && read && <p className="mt-0.5 text-xs font-medium text-success">Lu</p>}
            {mustRead && !read && (doc.fileVersion ?? 1) > 1 && (
              <p className="mt-1 text-xs font-medium text-warning-text">Nouvelle version du fichier : à lire.</p>
            )}
            {override && (
              <p className="mt-1 text-xs text-muted-foreground">
                En tant que SM, vous pouvez remplacer ou reclasser ce fichier. L’action est journalisée.
              </p>
            )}
            {busy && !busy.error && (
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Remplacement… {busy.progress} %
              </p>
            )}
            {busy?.error && (
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-destructive">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden /> {busy.error}
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 pl-6 sm:pl-0">
          {mustRead && !read ? (
            <Button size="sm" className="h-8 px-2.5" onClick={open} aria-label={`Lire ${doc.name}`}>
              <Eye /> Lire
            </Button>
          ) : (
            <Button size="sm" variant="outline" className="h-8 px-2.5" onClick={open} aria-label={`Aperçu : ${doc.name}`}>
              <Eye /> <span className="hidden sm:inline">Aperçu</span>
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            title="Télécharger"
            aria-label={`Télécharger ${doc.name}`}
            onClick={async () => {
              try {
                saveBlob(await fetchFile(doc), doc.name);
                onPreviewRead(doc)('downloaded'); // opened in Word or Excel: counts as read when it must
              } catch {
                fail('Le téléchargement a échoué.');
              }
            }}
          >
            <Download />
          </Button>
          {manage && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="h-8 w-8" title="Autres actions" aria-label={`Autres actions : ${doc.name}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="max-w-56 truncate text-xs font-normal text-muted-foreground">{doc.name}</DropdownMenuLabel>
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
                <DropdownMenuItem className="text-destructive" onSelect={() => setDeleting(doc)}>
                  Supprimer…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </li>
    );
  }

  function renderUpload(item: PendingUpload) {
    const kind = kindOf(item.file.name, item.file.type);
    const Icon = kind.includes('excel') ? FileSpreadsheet : FileText;
    return (
      <li className={cn('flex flex-col gap-1.5 rounded-md bg-muted/40 px-2 py-1.5 sm:flex-row sm:items-center sm:gap-3', item.error && 'bg-destructive/5')}>
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <p className="break-words text-[13px] font-medium leading-5 [overflow-wrap:anywhere]">{item.file.name}</p>
            <p className="text-xs leading-4 text-muted-foreground">
              {KIND_LABEL[kind]} · {formatSize(item.file.size)}
            </p>
            {!item.error && (
              <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                <div
                  className="h-1.5 w-32 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-label={`Envoi de ${item.file.name}`}
                  aria-valuenow={item.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className="h-full bg-primary transition-all" style={{ width: `${item.progress}%` }} />
                </div>
                Envoi… {item.progress} %
              </div>
            )}
            {item.error && (
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-destructive">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden /> Échec : {item.error}
              </p>
            )}
          </div>
        </div>
        {item.error && (
          <div className="flex shrink-0 items-center gap-0.5 pl-6 sm:pl-0">
            <Button size="sm" variant="outline" className="h-8 px-2.5" onClick={() => retry(item)}>
              <RefreshCw /> Réessayer
            </Button>
            <Button size="sm" variant="ghost" className="h-8 px-2.5" onClick={() => dismiss(item.key)}>
              Retirer
            </Button>
          </div>
        )}
      </li>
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
  if (reader) {
    return (
      <div className="mt-0.5 space-y-0.5 text-[13px] leading-5">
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
    <div className="mt-0.5 space-y-0.5 text-[13px] leading-5">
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
  const [name, setName] = React.useState(doc.name);
  const [category, setCategory] = React.useState<DocumentCategory>(doc.category);
  const [description, setDescription] = React.useState(doc.description ?? '');
  const [saving, setSaving] = React.useState(false);
  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <form
        onSubmit={async e => {
          e.preventDefault();
          setSaving(true);
          await onSave({ name: name.trim() || doc.name, category, description: description.trim() });
          setSaving(false);
        }}
        className="grid gap-4"
      >
        <DialogHeader>
          <DialogTitle>Renommer ou changer de pièce</DialogTitle>
          <DialogDescription>Les changements sont enregistrés dans l’historique du document.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="doc-name">Nom du fichier</Label>
          <Input id="doc-name" value={name} onChange={e => setName(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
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
        <div className="grid gap-1.5">
          <Label htmlFor="doc-label">Libellé (facultatif)</Label>
          <Input id="doc-label" placeholder="ex. Annexe 1 : plans" value={description} onChange={e => setDescription(e.target.value)} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Annuler
          </Button>
          <Button type="submit" disabled={saving}>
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
        <div className="grid gap-1.5">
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
