'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Circle, Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { Document, ProjectStage } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { downloadFile } from '@/lib/auth-utils';
import { checkPhaseGating } from '@/lib/phase-gating';
import { getConsultationDocumentsForStage, isConsultationRequiredForStage } from '@/lib/required-documents-config';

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
}

const documentKey = (doc: Document) => doc.id || doc.name || '';

/**
 * The documents the user must open before validating or returning the DAO, shown beside the action so the gate's
 * condition is visible before pressing the button. Same rules as the gate the SM and CE views run
 * (checkPhaseGating, called there without a user id): the stage's categories, or every document when none are
 * listed, each counted once this user has downloaded it.
 */
export function ConsultationChecklist({
  projectId,
  stage,
  documents,
  loadFailed = false,
  gated = true,
}: ConsultationChecklistProps) {
  const { toast } = useToast();
  const { isConsulted, markAsConsulted, getConsultedIds } = useDocumentConsultation(projectId);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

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

  const handleOpen = async (doc: Document, key: string) => {
    if (!doc.id && (!doc.url || doc.url === '#')) {
      toast({
        variant: 'destructive',
        title: 'Document indisponible',
        description: "Ce document n'a pas de fichier à ouvrir.",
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
                  gated ? 'Requis avant de valider ou de retourner le DAO.' : 'Recommandé avant de vous prononcer.'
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
                  'flex items-center gap-3 rounded-md border px-3 py-2',
                  consulted ? 'border-success/30 bg-success/5' : 'border-border'
                )}
              >
                {consulted ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={doc.name}>
                    {doc.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {doc.category}
                    {' · '}
                    {consulted ? 'Consulté' : 'À consulter'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={consulted ? 'ghost' : 'outline'}
                  className="shrink-0"
                  onClick={() => handleOpen(doc, key)}
                  disabled={downloadingKey === key}
                  aria-label={`${consulted ? 'Ouvrir à nouveau' : 'Consulter'} : ${doc.name}`}
                >
                  {downloadingKey === key ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="ml-1.5 hidden sm:inline">{consulted ? 'Ouvrir' : 'Consulter'}</span>
                </Button>
              </li>
            ))}
          </ul>
          {absentCategories.length > 0 && (
            <p className="text-xs text-muted-foreground">Non déposé : {absentCategories.join(', ')}</p>
          )}
          {gated && (
            <p
              role="status"
              className={cn('flex items-center gap-1.5 text-sm font-medium', ready ? 'text-success' : 'text-warning')}
            >
              {ready ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Vous pouvez valider ou retourner le DAO.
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
    </Card>
  );
}
