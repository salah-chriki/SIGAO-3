'use client';

import { useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Download, Eye, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { ROW_BUTTON, ROW_CONTROL, ROW_TARGET } from '@/components/shared/row-link';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import { cn } from '@/lib/utils';
import type { Document, ProjectStage } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { downloadFile } from '@/lib/auth-utils';
import { checkPhaseGating } from '@/lib/phase-gating';
import { pieceOf } from '@/lib/document-categories';
import { forwardBlockedByReviews, returnBlockedByReviews, type DossierReviews } from '@/lib/document-review';
import { getConsultationDocumentsForStage, isConsultationRequiredForStage } from '@/lib/required-documents-config';
import { PreviewDialog } from '@/components/shared/dao-documents-v2/preview-dialog';
import { Meter } from '@/components/shared/dao-documents-v2/meter';
import { ReviewBadge } from '@/components/shared/dao-documents-v2/review-parts';
import type { DossierDocument } from '@/components/shared/dao-documents-v2/use-dao-documents';

interface ConsultationChecklistProps {
  projectId: string;
  stage: ProjectStage;
  documents: Document[];
  /** The documents could not be loaded: nothing can be checked, and the gate refuses */
  loadFailed?: boolean;
  /**
   * The two decisions the reading unlocks, worded like the view's buttons, for "Requis avant de … ou de …" and
   * "Vous pouvez … ou …": ['transmettre le DAO au CE', 'le retourner au ST']
   */
  decisions: [string, string];
  /**
   * The per-version reviews of this stage (useDaoReviews), when the view has them: each piece's decision is shown on
   * its row, and the panel only says the decisions are open once the reviews allow them too (same rules as the view's
   * buttons: forwardBlockedByReviews / returnBlockedByReviews).
   */
  reviews?: DossierReviews | null;
  /** The view's reviews or documents are still loading: nothing is counted or judged until they are known */
  pending?: boolean;
  /** The viewer: their own uploads need no decision from them, like the view's gate */
  userId?: string;
  /** Opens « Documents du DAO », where the decisions on each piece are made */
  onOpenDocuments?: () => void;
}

const documentKey = (doc: Document) => doc.id || doc.name || '';

/** "de valider", "d’émettre": the preposition, elided before a vowel */
const de = (verb: string) => (/^[aeéèêiouyh]/i.test(verb) ? `d’${verb}` : `de ${verb}`);

/**
 * The documents the user must open before deciding on the DAO (SM, CE, SB views), shown beside the action so the
 * gate's condition is visible before pressing the button. Same rules as the gate those views run (checkPhaseGating,
 * called there without a user id): the stage's categories, or every document when none are listed, each counted once
 * this user has opened it.
 *
 * Reads like « Documents du DAO »: the piece's label, « Lu » / « À lire », a progress bar. Only the next document to
 * read gets the primary « Aperçu », so there is one obvious next step. Categories nobody uploaded are listed as rows
 * too (they don't block the gate at these stages, so neutral, not « Manquant »). When everything was already read on
 * arrival, the list folds away behind « Revoir les documents »; reading the last one here keeps it open, so focus
 * and layout don't jump.
 */
export function ConsultationChecklist({
  projectId,
  stage,
  documents,
  loadFailed = false,
  decisions,
  reviews = null,
  pending = false,
  userId,
  onOpenDocuments,
}: ConsultationChecklistProps) {
  const { toast } = useToast();
  const { isConsulted, markAsConsulted, getConsultedIds, loaded: readsLoaded } = useDocumentConsultation(projectId);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [preview, setPreview] = useState<Document | null>(null);
  /** The user opened something here, or asked to see the list: never fold it away under them */
  const [engaged, setEngaged] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);

  const categories = useMemo(() => getConsultationDocumentsForStage(stage), [stage]);
  const scoped = useMemo(
    () =>
      categories.length > 0 ? documents.filter(doc => doc.category && categories.includes(doc.category)) : documents,
    [categories, documents]
  );
  const absentCategories = categories.filter(category => !documents.some(doc => doc.category === category));
  const uploaders = useMemo(() => new Map(documents.map(d => [d.id || '', d.uploadedBy || ''])), [documents]);
  const { visible, remaining, more } = useShowMore(scoped, 8, stage);

  if (!isConsultationRequiredForStage(stage)) return null;

  // the reads and decisions are fetched after the page: until both are known, no count, no list, no verdict, so
  // the panel doesn't show « 0 sur N consultés » and then fold away
  const checking = !loadFailed && (!readsLoaded || pending);
  const rows = scoped.map(doc => ({ doc, key: documentKey(doc), consulted: isConsulted(documentKey(doc)) }));
  const consultedCount = rows.filter(row => row.consulted).length;
  // The summary comes from the gate itself, so this panel can never say "ready" while the action would refuse
  const allRead =
    !loadFailed && !checking && rows.length > 0 && checkPhaseGating(documents, stage, getConsultedIds()).canAdvance;
  // Reading is not the whole gate: the view's buttons also wait for a decision on each piece
  const forwardBlocked = forwardBlockedByReviews(reviews, userId, uploaders);
  const returnBlocked = returnBlockedByReviews(reviews);
  const decided = !!reviews?.reviewStage && !!reviews.reviewsRequired;
  const ready = allRead && !forwardBlocked;
  const reviewOf = (doc: Document) => reviews?.documents.find(r => r.documentId === doc.id);
  const collapsed = ready && !engaged;
  const hasList = !loadFailed && !checking && (rows.length > 0 || absentCategories.length > 0);

  /** Previous / next among the documents to consult that can be opened, in the list's order. */
  const navigationFor = (doc: Document) => {
    const order = rows.map(row => row.doc).filter(d => d.id);
    const i = order.findIndex(d => d.id === doc.id);
    if (i < 0) return undefined;
    return {
      position: i + 1,
      total: order.length,
      onPrevious: i > 0 ? () => setPreview(order[i - 1]) : undefined,
      onNext: i < order.length - 1 ? () => setPreview(order[i + 1]) : undefined,
    };
  };

  const handleDownload = async (doc: Document, key: string) => {
    setEngaged(true);
    if (!doc.id && (!doc.url || doc.url === '#')) {
      toast({
        variant: 'destructive',
        title: 'Document indisponible',
        description: 'Ce document n’a pas de fichier à ouvrir.',
      });
      return;
    }
    setDownloadingKey(key);
    const success = await downloadFile(
      doc.id ? `/api/documents/${doc.id}/download` : doc.url!,
      doc.name || 'document',
      {
        onError: error => toast({ variant: 'destructive', title: 'Échec du téléchargement', description: error }),
      }
    );
    setDownloadingKey(null);
    if (success) markAsConsulted(key, 'downloaded');
  };

  const summary = loadFailed
    ? 'Les documents n’ont pas pu être chargés. Rechargez la page pour pouvoir continuer.'
    : checking
      ? 'Vérification de vos lectures…'
      : rows.length === 0
        ? 'Aucun document à consulter à cette étape.'
        : ready
          ? `Tout est lu${decided ? ' et décidé' : ''}. Vous pouvez ${
              returnBlocked ? decisions[0] : `${decisions[0]} ou ${decisions[1]}`
            }.`
          : allRead
            ? `Tout est lu. ${forwardBlocked}`
            : `${consultedCount} sur ${rows.length} consulté${consultedCount > 1 ? 's' : ''}. Requis avant ${de(
                decisions[0]
              )} ou ${de(decisions[1])}.`;

  return (
    <Card>
      <CardHeader className="space-y-2 pb-3">
        <CardTitle>Documents à consulter</CardTitle>
        {/* a live region: each document read is announced, and so is "Tout est lu" */}
        <CardDescription
          role={loadFailed ? undefined : 'status'}
          className={cn(ready && 'text-success', allRead && !ready && 'font-medium text-warning-text')}
        >
          {summary}
        </CardDescription>
        {!loadFailed && !checking && rows.length > 0 && <Meter value={consultedCount} max={rows.length} />}
        {allRead && !ready && onOpenDocuments && (
          <Button variant="outline" size="sm" className="self-start" onClick={onOpenDocuments}>
            Décider dans Documents du DAO
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </CardHeader>
      {hasList && collapsed && (
        <CardContent>
          <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setEngaged(true)}>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
            Revoir les documents ({rows.length})
          </Button>
        </CardContent>
      )}
      {hasList && !collapsed && (
        <CardContent>
          <ul className="divide-y rounded-md border">
            {rows.slice(0, visible.length).map(({ doc, key, consulted }) => {
              const review = reviewOf(doc);
              return (
                <li
                  key={key}
                  className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2', doc.id && ROW_TARGET)}
                >
                  <div className="min-w-0 flex-1 basis-40">
                    {/* wraps rather than truncates: on a phone the name is what tells two pieces apart */}
                    <p className="break-words text-sm font-medium [overflow-wrap:anywhere]">{doc.name}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span>{pieceOf(doc.category).label}</span>
                      {consulted ? (
                        <StatusBadge tone="success">Lu</StatusBadge>
                      ) : (
                        <StatusBadge tone="pending">À lire</StatusBadge>
                      )}
                      {review?.state && <ReviewBadge state={review.state} />}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className={ROW_BUTTON}
                      disabled={!doc.id}
                      title={doc.id ? undefined : 'Aperçu indisponible : téléchargez le document'}
                      onClick={e => {
                        returnFocus.current = e.currentTarget;
                        setEngaged(true);
                        setPreview(doc);
                      }}
                      aria-label={`Aperçu : ${doc.name}`}
                      data-preview-for={doc.id}
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Aperçu</span>
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className={cn(ROW_CONTROL, 'size-8')}
                      onClick={() => handleDownload(doc, key)}
                      disabled={downloadingKey === key}
                      aria-label={`Télécharger : ${doc.name}`}
                      title="Télécharger"
                    >
                      {downloadingKey === key ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-4 w-4" aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                </li>
              );
            })}
            {absentCategories.map(category => (
              <li key={`absent-${category}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
                <span className="text-sm text-muted-foreground">{pieceOf(category).label}</span>
                <StatusBadge tone="neutral">Non déposé</StatusBadge>
              </li>
            ))}
          </ul>
          <ShowMoreButton remaining={remaining} onClick={more} label="documents à consulter" />
        </CardContent>
      )}

      <Dialog open={!!preview} onOpenChange={o => !o && setPreview(null)}>
        {preview?.id && (
          <PreviewDialog
            doc={preview as DossierDocument}
            readRequired
            onRead={async how => {
              if (isConsulted(documentKey(preview))) return undefined;
              // the dialog says whether the server recorded it, with its own retry
              return (await markAsConsulted(documentKey(preview), how)) !== false;
            }}
            onCloseAutoFocus={e => {
              e.preventDefault();
              const row = document.querySelector<HTMLElement>(`[data-preview-for="${CSS.escape(preview.id!)}"]`);
              (row ?? returnFocus.current)?.focus();
            }}
            navigation={navigationFor(preview)}
          />
        )}
      </Dialog>
    </Card>
  );
}
