'use client';

import type { Project, User, Document } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';
import { useEffect, useState, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { toApiDate } from '@/lib/formatDateTime';
import { Tabs } from '@/components/ui/tabs';
import { DaoTabPanel, DaoTabsList, useDaoTab, type DaoTab } from './dao-tabs';
import { NoActionPanel } from './no-action-panel';
import { ActionPanel, RemarkResponseNote } from './action-panel';
import { latestRemarkResponse } from '@/lib/remark-responses';
import { HistoryLog } from '@/components/shared/history-log';
import { DaoDetails } from './dao-details';
import { DaoDocumentsTab } from './dao-documents-tab';
import { ProvisionalTimeline } from './provisional-timeline';
import { hasUserPermission } from '@/lib/user-permissions';
import { useDaoReviews } from '@/hooks/use-dao-reviews';
import { forwardBlockedByReviews, returnBlockedByReviews } from '@/lib/document-review';
import { useDocumentStore } from '@/stores/document-store';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { useDocumentValidation } from '@/hooks/useDocumentValidation';
import {
  checkPhaseGating,
  documentsTodoCount,
  gateBlockedReason,
  getPhaseGatingWarningMessage,
} from '@/lib/phase-gating';
import { DecisionSummary } from './decision-summary';
import { ConsultationChecklist } from './consultation-checklist';
import { logger } from '@/lib/logger';

interface CeDaoViewProps {
  project: Project;
  user: User;
}

export default function CeDaoView({ project, user }: CeDaoViewProps) {
  const { updateProject } = useProjectStore();

  const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
  const tabs: DaoTab[] = canViewHistory
    ? ['actions', 'documents', 'dao', 'timeline', 'history']
    : ['actions', 'documents', 'dao', 'timeline'];
  const [activeTab, setActiveTab] = useDaoTab(tabs);
  const { toast } = useToast();
  const { handleApiError, showSuccess, showErrorWithoutTitle } = useErrorHandler();

  const isValidationStage = project.stage === PROJECT_STAGES.VALIDATION_CE;
  // The Service Marché's reply to the CE's remarks, when it transmitted the DAO again after them
  const smResponse = useMemo(() => latestRemarkResponse(project, 'CE'), [project]);

  // Document consultation and validation hooks (must be at top level)
  const { getConsultedIds, loaded: readsLoaded } = useDocumentConsultation(project.id || '');
  const { getAllValidations } = useDocumentValidation(project.id || '');
  const fetchDocuments = useDocumentStore(state => state.fetchDocuments);
  const storedDocuments = useDocumentStore(state => state.getDocuments(project.id || ''));

  const sourceDocuments = useMemo(() => {
    const projectDocuments = project.dao.documents;
    return Array.isArray(projectDocuments) && projectDocuments.length > 0 ? projectDocuments : storedDocuments;
  }, [project.dao.documents, storedDocuments]);

  const [documents, setDocuments] = useState<Document[]>(sourceDocuments);
  // set when the documents could not be loaded: the consultation gate must then refuse, not pass on "no documents"
  const [documentsLoadFailed, setDocumentsLoadFailed] = useState(false);
  // the dossier came without its documents: until the fetch answers, the gate would judge an empty list
  const [documentsFetched, setDocumentsFetched] = useState(false);
  const documentsLoading = sourceDocuments.length === 0 && !documentsFetched && !documentsLoadFailed;
  const [syncedFrom, setSyncedFrom] = useState(sourceDocuments);
  if (syncedFrom !== sourceDocuments) {
    setSyncedFrom(sourceDocuments);
    setDocuments(sourceDocuments);
  }

  useEffect(() => {
    const daoId = project.id || '';
    if (!daoId) return;

    const hasProjectDocs = Array.isArray(project.dao.documents) && project.dao.documents.length > 0;
    const hasStoredDocs = storedDocuments.length > 0;

    if (hasProjectDocs || hasStoredDocs) return;

    let cancelled = false;
    fetchDocuments(daoId)
      .then(fetched => {
        if (!cancelled) {
          setDocuments(fetched);
          setDocumentsLoadFailed(false);
          setDocumentsFetched(true);
        }
      })
      .catch(error => {
        logger.warn('Failed to prefetch DAO documents for gating:', error);
        if (!cancelled) setDocumentsLoadFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [project.id, project.dao.documents, storedDocuments, fetchDocuments]);

  // Consultation gate shared by validate and return actions
  const passesConsultationGate = (): boolean => {
    if (documentsLoadFailed) {
      toast({
        title: 'Avertissement',
        description:
          'Les documents n’ont pas pu être chargés : leur consultation ne peut pas être vérifiée. Veuillez recharger la page.',
        duration: 10000,
      });
      return false;
    }
    const validationMap = new Map(
      Array.from(getAllValidations().entries()).map(([docId, validation]) => [docId, validation.status])
    );
    const gatingCheck = checkPhaseGating(
      documents || [],
      PROJECT_STAGES.VALIDATION_CE,
      getConsultedIds(),
      validationMap
    );
    if (!gatingCheck.canAdvance) {
      toast({
        title: 'Avertissement',
        description: getPhaseGatingWarningMessage(gatingCheck, PROJECT_STAGES.VALIDATION_CE),
        duration: 10000,
      });
      return false;
    }
    return true;
  };

  // The same gate the actions run, shown before the click: the buttons wait until it passes
  const blockedReason = gateBlockedReason(
    checkPhaseGating(documents || [], PROJECT_STAGES.VALIDATION_CE, getConsultedIds()),
    documentsLoadFailed
  );
  // per-version reviews (document versions, step 5): the same rules the server applies to the move
  const { reviews, loading: reviewsLoading } = useDaoReviews(
    project.id || '',
    project.stage === PROJECT_STAGES.VALIDATION_CE
  );
  // reads and reviews arrive after the page: until both are known the decision stays disabled, with no reason
  // shown, rather than looking available for a moment and then switching off
  const gatesPending = !documentsLoadFailed && (reviewsLoading || !readsLoaded || documentsLoading);
  const uploaders = useMemo(() => new Map((documents || []).map(d => [d.id || '', d.uploadedBy || ''])), [documents]);
  const forwardReviewReason = forwardBlockedByReviews(reviews, user.id, uploaders);
  const returnReviewReason = returnBlockedByReviews(reviews);
  // the « Documents » tab's hint: pieces still to read or decide on, at the stage this view decides
  // no count until the reads and reviews are known: it used to show every piece, then drop
  const documentsTodo =
    project.stage === PROJECT_STAGES.VALIDATION_CE && !gatesPending
      ? documentsTodoCount(
          documents || [],
          PROJECT_STAGES.VALIDATION_CE,
          getConsultedIds(),
          reviews,
          user.id,
          uploaders
        )
      : 0;

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  // Remove the automatic marking of revisions as treated when displayed
  // This will be handled in the action handlers instead

  const handleValidate = async (submissionDate: Date, comments: string): Promise<boolean> => {
    if (!passesConsultationGate()) return false;
    try {
      // Mark the latest untreated revision as treated (sorted by date)
      const updatedRevisions = [...(project.dao.revisions || [])];
      const sortedRevisions = [...updatedRevisions].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      const latestUntreated = sortedRevisions.find(r => r.treated === false);
      if (latestUntreated) {
        const indexToUpdate = updatedRevisions.findIndex(
          r => r.date === latestUntreated.date && r.userId === latestUntreated.userId
        );
        if (indexToUpdate >= 0) {
          updatedRevisions[indexToUpdate] = { ...updatedRevisions[indexToUpdate], treated: true };
        }
      }

      const updatedProject: Project = {
        ...project,
        dao: {
          ...project.dao,
          stage: PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
          revisions: updatedRevisions,
        },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.DAO_VALIDATED_CE}`,
            details: comments || undefined,
            stage: PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
          },
        ],
      };
      await updateProject(updatedProject);

      showSuccess(
        'DAO validé',
        'Votre validation est enregistrée. Le dossier passe au Service Budget, qui doit valider l’estimation ; il reviendra ensuite au Service Marché pour la publication.'
      );
      return true;
    } catch (error) {
      handleApiError(error, 'validation de l’appel d’offres');
      return false;
    }
  };

  const handleRequestRevisions = async (submissionDate: Date, comments: string): Promise<boolean> => {
    if (!comments) {
      const errorDetails = handleApiError(
        new Error('Les commentaires sont obligatoires pour une demande de révision.'),
        'validation de formulaire'
      );
      showErrorWithoutTitle(errorDetails.userMessage);
      return false;
    }
    if (!passesConsultationGate()) return false;
    try {
      const updatedProject: Project = {
        ...project,
        dao: {
          ...project.dao,
          stage: PROJECT_STAGES.EXAMEN_SM,
          revisions: [
            ...(project.dao.revisions || []),
            { userId: user.id, from: user.role, comment: comments, date: new Date(), treated: false },
          ],
        },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.DAO_REVISION_REQUEST_CE,
            details: comments,
            stage: PROJECT_STAGES.EXAMEN_SM,
          },
        ],
      };
      await updateProject(updatedProject);

      showSuccess(
        'DAO retourné au Service Marché',
        'Vos remarques sont transmises. Le Service Marché les intègre (ou les relaie au Service Technique), puis vous soumet le DAO à nouveau.'
      );
      return true;
    } catch (error) {
      handleApiError(error, 'demande de révisions pour l’appel d’offres');
      return false;
    }
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <DaoTabsList tabs={tabs} project={project} user={user} documentsTodo={documentsTodo} />

      <DaoTabPanel value="actions">
        {!isValidationStage ? (
          <NoActionPanel project={project} user={user} onOpenTab={setActiveTab} />
        ) : (
          // The documents to consult sit beside the decision they gate
          <ActionPanel
            title="Examiner et valider le DAO"
            instruction="Consultez les pièces requises, vérifiez le dossier, puis validez-le ou demandez des révisions."
            onOpenDocuments={() => setActiveTab('documents')}
            outcomes={[
              {
                when: 'Si vous validez',
                then: 'le dossier passe au Service Budget, qui valide l’estimation avant la publication.',
              },
              {
                when: 'Si vous demandez des révisions',
                then: 'le dossier retourne au Service Marché avec vos remarques ; il vous sera soumis à nouveau.',
              },
            ]}
            blockedReason={gatesPending ? null : (blockedReason ?? forwardReviewReason)}
            blockedId="ce-decision-blocked"
            stickyActions
            aside={
              <ConsultationChecklist
                projectId={project.id || ''}
                stage={PROJECT_STAGES.VALIDATION_CE}
                documents={documents || []}
                loadFailed={documentsLoadFailed}
                decisions={['valider l’appel d’offres', 'demander des révisions']}
                reviews={reviews}
                pending={reviewsLoading || documentsLoading}
                userId={user.id}
                onOpenDocuments={() => setActiveTab('documents')}
              />
            }
            actions={
              <>
                {returnReviewReason && !blockedReason && !gatesPending && (
                  <span id="ce-return-blocked" className="sr-only">
                    {returnReviewReason}
                  </span>
                )}
                <ActionDialogWithDate
                  triggerButton={
                    <Button
                      variant="outline"
                      disabled={gatesPending || !!blockedReason || !!returnReviewReason}
                      title={!blockedReason && !gatesPending ? (returnReviewReason ?? undefined) : undefined}
                      aria-describedby={
                        blockedReason ? 'ce-decision-blocked' : returnReviewReason ? 'ce-return-blocked' : undefined
                      }
                    >
                      <X aria-hidden="true" />
                      Demander des révisions
                    </Button>
                  }
                  title="Demander des révisions ?"
                  description="Le dossier sera retourné au Service Marché avec vos remarques."
                  comment={{
                    label: 'Remarques',
                    hint: 'Précisez ce qui doit être corrigé : elles sont transmises au Service Marché.',
                    required: true,
                  }}
                  draftId={`ce-revisions:${project.id}`}
                  onConfirm={handleRequestRevisions}
                  lastActionDate={lastActionDate}
                  confirmButtonVariant="destructive"
                  confirmButtonText="Demander des révisions"
                />
                <ActionDialogWithDate
                  triggerButton={
                    <Button
                      disabled={gatesPending || !!blockedReason || !!forwardReviewReason}
                      aria-describedby={
                        !gatesPending && (blockedReason || forwardReviewReason) ? 'ce-decision-blocked' : undefined
                      }
                    >
                      <Check aria-hidden="true" />
                      Valider l’appel d’offres
                    </Button>
                  }
                  title="Valider l’appel d’offres ?"
                  description="L’appel d’offres sera validé et transmis au Service Budget pour la validation de l’estimation. Cette action est irréversible."
                  comment={{
                    label: 'Observations (facultatif)',
                    hint: 'Jointes à votre validation et visibles dans l’historique.',
                  }}
                  draftId={`ce-validate:${project.id}`}
                  onConfirm={handleValidate}
                  lastActionDate={lastActionDate}
                  confirmButtonText="Valider l’appel d’offres"
                />
              </>
            }
          >
            {smResponse && (
              <RemarkResponseNote from="du Service Marché" date={smResponse.date} text={smResponse.text} />
            )}
            <DecisionSummary project={project} />
          </ActionPanel>
        )}
      </DaoTabPanel>

      <DaoTabPanel value="documents">
        <DaoDocumentsTab project={project} user={user} canEdit={isValidationStage} />
      </DaoTabPanel>

      <DaoTabPanel value="dao">
        <DaoDetails project={project} user={user} onOpenDocuments={() => setActiveTab('documents')} />
      </DaoTabPanel>

      <DaoTabPanel value="timeline">
        <ProvisionalTimeline project={project} />
      </DaoTabPanel>

      {canViewHistory && (
        <DaoTabPanel value="history">
          <HistoryLog history={project.history} markets={project.markets} lots={project.dao.lots} />
        </DaoTabPanel>
      )}
    </Tabs>
  );
}
