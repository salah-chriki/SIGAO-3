'use client';

import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Circle, Download, Eye, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils';
import type { Document, ProjectStage } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { downloadFile } from '@/lib/auth-utils';
import { checkPhaseGating } from '@/lib/phase-gating';
import { getConsultationDocumentsForStage, isConsultationRequiredForStage } from '@/lib/required-documents-config';
import { PreviewDialog } from '@/components/shared/dao-documents-v2/preview-dialog';
import type { DossierDocument } from '@/components/shared/dao-documents-v2/use-dao-documents';

interface ConsultationChecklistProps {
  projectId: string;
  stage: ProjectStage;
  documents: Document[];
  /** The documents could not be loaded: nothing can be checked, and the gate refuses */
  loadFailed?: boolean;
  /**
   * Whether the view enforces the consultation before the action (SM, CE). When it doesn't (SB at the estimation),
   * the list is a recommendation: it says so and makes no promise about the action.
   */
  gated?: boolean;
  /** The two decisions the reading unlocks, for the copy (by default "valider" / "retourner le DAO") */
  decisions?: [string, string];
}

const documentKey = (doc: Document) => doc.id || doc.name || '';

/** "de valider", "d’émettre": the preposition, elided before a vowel */
const de = (verb: string) => (/^[aeéèêiouyh]/i.test(verb) ? `d’${verb}` : `de ${verb}`);

/**
 * The documents the user must open before validating or returning the DAO, shown beside the action so the gate's
 * condition is visible before pressing the button. Same rules as the gate the SM and CE views run
 * (checkPhaseGating, called there without a user id): the stage's categories, or every document when none are
 * listed, each counted once this user has opened it.
 *
 * Each row: its status (required or recommended, read or not), "Aperçu" as the main action (the in-page preview of
 * "Documents du DAO": loading and error states, download offered for formats it can't show; a document counts as
 * read once its content is on screen) and "Télécharger" (counts as read too).
 */
export function ConsultationChecklist({
  projectId,
  stage,
  documents,
  loadFailed = false,
  gated = true,
  decisions = ['valider', 'retourner le DAO'],
}: ConsultationChecklistProps) {
  const { toast } = useToast();
  const { isConsulted, markAsConsulted, getConsultedIds } = useDocumentConsultation(projectId);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [preview, setPreview] = useState<Document | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const categories = useMemo(() => getConsultationDocumentsForStage(stage), [stage]);
  const scoped = useMemo(
    () =>
      categories.length > 0 ? documents.filter(doc => doc.category && categories.includes(doc.category)) : documents,
    [categories, documents]
  );
  const absentCategories = categories.filter(category => !documents.some(doc => doc.category === category));

  if (!isConsultationRequiredForStage(stage)) return null;

  const rows = scoped.map(doc => ({ doc, key: documentKey(doc), consulted: isConsulted(documentKey(doc)) }));
  const consultedCount = rows.filter(row => row.consulted).length;
  // The summary comes from the gate itself, so this panel can never say "ready" while the action would refuse
  const ready = !loadFailed && checkPhaseGating(documents, stage, getConsultedIds()).canAdvance;
  const requirement = gated ? 'Requis' : 'Recommandé';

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
    if (!doc.id && (!doc.url || doc.url === '#')) {
      toast({
        variant: 'destructive',
        title: 'Document indisponible',
        description: "Ce document n’a pas de fichier à ouvrir.",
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

  return (
    <Card>
      <CardHeader className="space-y-1 pb-3">
        <CardTitle className="text-base">Documents à consulter</CardTitle>
        <CardDescription>
          {loadFailed
            ? gated
              ? 'Les documents n’ont pas pu être chargés. Rechargez la page pour pouvoir continuer.'
              : 'Les documents n’ont pas pu être chargés. Rechargez la page pour les consulter.'
            : rows.length === 0
              ? 'Aucun document à consulter à cette étape.'
              : `${consultedCount} sur ${rows.length} consulté${consultedCount > 1 ? 's' : ''}. ${
                  gated ? `Requis avant ${de(decisions[0])} ou ${de(decisions[1])}.` : 'Recommandé avant de vous prononcer.'
                }`}
        </CardDescription>
      </CardHeader>
      {!loadFailed && (rows.length > 0 || absentCategories.length > 0) && (
        <CardContent className="space-y-3">
          <ul className="space-y-2">
            {rows.map(({ doc, key, consulted }) => (
              <li
                key={key}
                className={cn(
                  'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border px-3 py-2',
                  consulted ? 'border-success-border bg-success-subtle' : 'border-border'
                )}
              >
                {consulted ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1 basis-40">
                  {/* wraps rather than truncates: on a phone the name is what tells two pieces apart */}
                  <p className="break-words text-sm font-medium [overflow-wrap:anywhere]">{doc.name}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{doc.category}</span>
                    <StatusBadge tone="neutral" icon={null}>
                      {requirement}
                    </StatusBadge>
                    {consulted ? (
                      <StatusBadge tone="success">Lu</StatusBadge>
                    ) : (
                      <StatusBadge tone="pending">Non lu</StatusBadge>
                    )}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="sm"
                    variant={consulted ? 'outline' : 'default'}
                    disabled={!doc.id}
                    title={doc.id ? undefined : 'Aperçu indisponible : téléchargez le document'}
                    onClick={e => {
                      returnFocus.current = e.currentTarget;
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
                    className="h-9 w-9"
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
            ))}
          </ul>
          {absentCategories.length > 0 && (
            <p className="text-xs text-muted-foreground">Non déposé : {absentCategories.join(', ')}</p>
          )}
          {gated && (
            <p
              role="status"
              className={cn('flex items-center gap-2 text-sm font-medium', ready ? 'text-success' : 'text-warning-text')}
            >
              {ready ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Vous pouvez {decisions[0]} ou {decisions[1]}.
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Consultez les documents restants pour
                  continuer.
                </>
              )}
            </p>
          )}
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
