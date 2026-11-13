'use client';

import { Button } from '@/components/ui/button';
import { Send, FileSignature, Megaphone, AlertTriangle, AlertCircle } from 'lucide-react';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { Project, Document } from '@/lib/types';
import { useMemo } from 'react';
import { hasDgApprovalDocument } from './dg-approval';
import { DgApprovalCard } from './dg-approval-card';
import { DossierCheck, StepSequence } from '../action-panel';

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
      <StepSequence
        label="Étapes de la publication"
        steps={[
          { label: "Signer l’appel d’offres", done: !!project.dao.daoSigned },
          {
            label: "Publier l’appel d’offres",
            done: !!project.dao.isPublished,
            hint: hasDgApproval ? "Accord du DG joint" : "Requiert l’accord du DG",
          },
          { label: "Transmettre à la commission", done: false, hint: "Ouvre la période de soumission" },
        ]}
      />

      {sbEstimationVerdict && (
        <DossierCheck
          title="Estimation du Service Budget"
          status={sbEstimationVerdict.approved ? 'Validée' : 'Réserve'}
          tone={sbEstimationVerdict.approved ? 'success' : 'warning'}
          attention={!sbEstimationVerdict.approved}
          description={
            sbEstimationVerdict.approved
              ? "Le Service Budget a validé l’estimation de l’appel d’offres."
              : "Le Service Budget a émis une réserve. Lisez ses remarques : publier malgré la réserve demandera une justification."
          }
          quote={sbEstimationVerdict.comment}
        />
      )}

      {!project.dao.isPublished && (
        <DgApprovalCard
          documents={documents}
          onGoToDocuments={onGoToDocuments}
          daoId={project.id}
          onDocumentAdded={onDocumentAdded}
        />
      )}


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
          confirmButtonText="Signer l’appel d’offres"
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
                    hint: 'Elle est enregistrée avec la décision et transmise au SB.',
                    minLength: OVERRIDE_JUSTIFICATION_MIN,
                    placeholder: 'Pourquoi la publication est-elle maintenue ?',
                    required: true,
                  }
                : undefined
            }
            draftId={sbReserveOpen ? `sm-publish-override:${project.id}` : undefined}
            onConfirm={(date, justification) => handlePublishTender(date, sbReserveOpen ? justification : undefined)}
            lastActionDate={lastActionDate}
            confirmButtonVariant="success"
            confirmButtonText={sbReserveOpen ? 'Publier malgré la réserve' : 'Publier l’appel d’offres'}
          >
            {sbReserveOpen && (
              <Alert variant="warning" className="border-l-4 border-l-warning">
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
          </ActionDialogWithDate>
          {!hasDgApproval && (
            <p id="publish-blocked" className="flex items-start gap-2 text-sm font-medium text-warning-text">
              <AlertCircle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
              La publication attend l’accord du DG : joignez-le ci-dessus.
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
          confirmButtonText="Transmettre à la commission"
        />
      )}
    </div>
  );
}
