'use client';

import { Button } from '@/components/ui/button';
import { Send, FileSignature, Megaphone, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { Project, Document } from '@/lib/types';
import { useState, useMemo } from 'react';
import { hasDgApprovalDocument } from './dg-approval';
import { DgApprovalCard } from './dg-approval-card';

interface PublicationActionsProps {
  project: Project;
  /** Document-store-aware list from the parent view (the source of truth for documents). */
  documents: Document[];
  /** Switches to the Documents tab so the DG agreement can be uploaded. */
  onGoToDocuments: () => void;
  /** A document uploaded from the action area (the DG agreement), to add to the parent's document list */
  onDocumentAdded?: (document: Document) => void;
  handleTransmitToCommission: (actionDate: Date) => unknown;
  handleSignDao: (actionDate: Date) => unknown;
  handlePublishTender: (actionDate: Date, overrideJustification?: string) => unknown;
}

// Same minimum as the API (ProjectService.OverrideJustificationMinLength)
const OVERRIDE_JUSTIFICATION_MIN = 20;

export function PublicationActions({
  project,
  documents,
  onGoToDocuments,
  onDocumentAdded,
  handleTransmitToCommission,
  handleSignDao,
  handlePublishTender,
}: PublicationActionsProps) {
  const [justificationError, setJustificationError] = useState<string>();

  // DG approval is satisfied as soon as an "Accord du DG" document is present on the DAO.
  const hasDgApproval = useMemo(() => hasDgApprovalDocument(documents), [documents]);

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  // SB estimation verdict, read from history (no dedicated field — mirrors recentCeComment).
  // The latest SB estimation action tells us validated vs. réserve; its details carry the comment.
  const sbEstimationVerdict = useMemo(() => {
    const sbEvent = project.history
      .filter(h => h.action.includes('DAO_ESTIMATION_VALIDATED_SB') || h.action.includes('DAO_ESTIMATION_REJECTED_SB'))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
    if (!sbEvent) return null;
    return { approved: sbEvent.action.includes('DAO_ESTIMATION_VALIDATED_SB'), comment: sbEvent.details };
  }, [project.history]);
  // Publishing now would override the SB's réserve: a written justification is required (audit R6)
  const sbReserveOpen = !!sbEstimationVerdict && !sbEstimationVerdict.approved;

  return (
    <div className="space-y-4">

      {sbEstimationVerdict && (
        <Alert
          variant={sbEstimationVerdict.approved ? 'default' : 'destructive'}
          className={cn('border-l-4', sbEstimationVerdict.approved ? 'border-l-success' : 'border-l-warning')}
        >
          {sbEstimationVerdict.approved ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          <AlertTitle>
            {sbEstimationVerdict.approved
              ? 'Estimation validée par le Service Budget'
              : "Réserve du Service Budget sur l’estimation"}
          </AlertTitle>
          <AlertDescription>
            {sbEstimationVerdict.approved
              ? "Le SB a validé l’estimation de l’appel d’offres."
              : "Le SB a émis une réserve sur l’estimation. Examinez ses remarques avant de publier."}
            {sbEstimationVerdict.comment && <p className="mt-2 italic">"{sbEstimationVerdict.comment}"</p>}
          </AlertDescription>
        </Alert>
      )}

      {!project.dao.isPublished && (
        <DgApprovalCard
          documents={documents}
          onGoToDocuments={onGoToDocuments}
          daoId={project.id}
          onDocumentAdded={onDocumentAdded}
        />
      )}

      <h4 className="font-semibold">Publication de l’appel d’offres</h4>
      <Alert>
        <Megaphone className="h-4 w-4" />
        <AlertTitle>Prêt pour publication</AlertTitle>
        <AlertDescription>
          {!project.dao.daoSigned
            ? "L’appel d’offres a été validé. Veuillez maintenant signer le dossier."
            : !project.dao.isPublished
              ? "Appel d’offres signé. Vous pouvez maintenant publier l’appel d’offres."
              : "Appel d’offres publié. Transmettez-le à la commission d’appel d’offres."}
        </AlertDescription>
      </Alert>

      {!project.dao.daoSigned && (
        <ActionDialogWithDate
          triggerButton={
            <Button>
              <FileSignature className="mr-2 h-4 w-4" />
              Signer l’appel d’offres
            </Button>
          }
          title="Signer l’appel d’offres ?"
          description="Votre signature sera enregistrée sur le dossier d’appel d’offres."
          onConfirm={date => handleSignDao(date)}
          lastActionDate={lastActionDate}
          confirmButtonText="Signer"
        />
      )}

      {project.dao.daoSigned && !project.dao.isPublished && (
        <div className="space-y-2">
          <ActionDialogWithDate
            triggerButton={
              <Button variant="success" disabled={!hasDgApproval} aria-describedby={!hasDgApproval ? 'publish-blocked' : undefined}>
                <Megaphone className="mr-2 h-4 w-4" />
                Publier l’appel d’offres
              </Button>
            }
            title="Publier l’appel d’offres ?"
            description="L’appel d’offres sera marqué comme publié. Il passera à l’étape « Appel d’offres » lors de sa transmission à la commission. Cette action est irréversible."
            comment={
              sbReserveOpen
                ? {
                    label: 'Justification de la publication malgré la réserve',
                    hint: `Obligatoire, ${OVERRIDE_JUSTIFICATION_MIN} caractères minimum.`,
                    placeholder: 'Pourquoi la publication est-elle maintenue ?',
                    required: true,
                  }
                : undefined
            }
            draftId={sbReserveOpen ? `sm-publish-override:${project.id}` : undefined}
            onConfirm={(date, justification) => {
              if (sbReserveOpen && justification.length < OVERRIDE_JUSTIFICATION_MIN) {
                setJustificationError(
                  `La justification doit compter au moins ${OVERRIDE_JUSTIFICATION_MIN} caractères (${justification.length} actuellement).`
                );
                return false;
              }
              setJustificationError(undefined);
              return handlePublishTender(date, sbReserveOpen ? justification : undefined);
            }}
            lastActionDate={lastActionDate}
            confirmButtonVariant="success"
            confirmButtonText={sbReserveOpen ? 'Publier malgré la réserve' : 'Publier'}
          >
            {sbReserveOpen && (
              <Alert variant="destructive" className="border-l-4 border-l-warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Le SB a émis une réserve sur l’estimation</AlertTitle>
                <AlertDescription>
                  {sbEstimationVerdict?.comment ? (
                    <span className="italic">« {sbEstimationVerdict.comment} »</span>
                  ) : (
                    'Aucun commentaire.'
                  )}
                  <br />
                  Publier malgré cette réserve est une décision du Service Marché : elle sera enregistrée avec votre
                  justification et le SB en sera informé.
                </AlertDescription>
              </Alert>
            )}
            {justificationError && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {justificationError}
              </p>
            )}
          </ActionDialogWithDate>
          {!hasDgApproval && (
            <p id="publish-blocked" className="text-sm text-muted-foreground">
              La publication attend l’accord du DG (document « Accord du DG ») : ajoutez-le ci-dessus.
            </p>
          )}
        </div>
      )}

      {project.dao.daoSigned && project.dao.isPublished && (
        <ActionDialogWithDate
          triggerButton={
            <Button>
              <Send className="mr-2 h-4 w-4" />
              Transmettre à la commission
            </Button>
          }
          title="Transmettre à la commission ?"
          description="La transmission de l’appel d’offres à la commission sera enregistrée ; le dossier passe à l’étape « Appel d’offres »."
          onConfirm={date => handleTransmitToCommission(date)}
          lastActionDate={lastActionDate}
          confirmButtonText="Transmettre"
        />
      )}
    </div>
  );
}
