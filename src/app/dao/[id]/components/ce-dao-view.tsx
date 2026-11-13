'use client';

import type { Project, User, Document } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';
import { useEffect, useState, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { toApiDate } from '@/lib/formatDateTime';
import { Tabs } from '@/components/ui/tabs';
import { DaoTabPanel, DaoTabsList, useDaoTab, type DaoTab } from './dao-tabs';
import { NoActionPanel } from './no-action-panel';
import { ActionPanel } from './action-panel';
import { HistoryLog } from '@/components/shared/history-log';
import { DaoDetails } from './dao-details';
import { ProvisionalTimeline } from './provisional-timeline';
import { hasUserPermission } from '@/lib/user-permissions';
import { useDocumentStore } from '@/stores/document-store';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { useDocumentValidation } from '@/hooks/useDocumentValidation';
import { checkPhaseGating, gateBlockedReason, getPhaseGatingWarningMessage } from '@/lib/phase-gating';
import { DecisionSummary } from './decision-summary';
import { ConsultationChecklist } from './consultation-checklist';

interface CeDaoViewProps {
  project: Project;
  user: User;
}

export default function CeDaoView({ project, user }: CeDaoViewProps) {
  const { updateProject } = useProjectStore();
  const { addNotification } = useNotificationStore();
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
  const [isLoading, setIsLoading] = useState(false);
  const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
  const tabs: DaoTab[] = canViewHistory ? ['actions', 'dao', 'timeline', 'history'] : ['actions', 'dao', 'timeline'];
  const [activeTab, setActiveTab] = useDaoTab(tabs);
  const { toast } = useToast();
  const { handleApiError, showSuccess, showErrorWithoutTitle } = useErrorHandler();

  const isValidationStage = project.stage === PROJECT_STAGES.VALIDATION_CE;

  // Document consultation and validation hooks (must be at top level)
  const { getConsultedIds } = useDocumentConsultation(project.id || '');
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
  useEffect(() => {
    setDocuments(sourceDocuments);
  }, [sourceDocuments]);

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
        }
      })
      .catch(error => {
        console.warn('Failed to prefetch DAO documents for gating:', error);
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
          "Les documents n’ont pas pu être chargés : leur consultation ne peut pas être vérifiée. Veuillez recharger la page.",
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
    setIsLoading(true);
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

      if (project.id) {
        await addNotification({
          userRole: 'SB',
          actorId: user.id,
          projectId: project.id,
          message: `L’appel d’offres "${project.name}" a été validé par le CE et attend la validation de l’estimation par le SB.`,
        });
      }

      showSuccess('Validé!', "L’appel d’offres a été validé et transmis au SB pour validation de l’estimation.");
      return true;
    } catch (error) {
      handleApiError(error, "validation de l’appel d’offres");
      return false;
    } finally {
      setIsLoading(false);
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
    setIsLoading(true);
    try {
      const updatedProject: Project = {
        ...project,
        dao: {
          ...project.dao,
          stage: PROJECT_STAGES.VALIDATION_SM,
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
            stage: PROJECT_STAGES.VALIDATION_SM,
          },
        ],
      };
      await updateProject(updatedProject);

      if (project.id) {
        await addNotification({
          userRole: 'SM',
          actorId: user.id,
          projectId: project.id,
          message: `La CE demande des révisions pour l’appel d’offres "${project.name}".`,
        });
      }

      showSuccess('Révisions demandées', 'Le projet a été retourné au Service Marché pour traitement.');
      return true;
    } catch (error) {
      handleApiError(error, "demande de révisions pour l’appel d’offres");
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const projectDirectionName = directionAbbrMap.get(project.directionId) || project.directionId;
  const projectDivisionName = divisionAbbrMap.get(project.divisionId) || project.divisionId;
  const pmDirectionName = projectMaster ? directionAbbrMap.get(projectMaster.directionId) : '';
  const pmDivisionName = projectMaster ? divisionAbbrMap.get(projectMaster.divisionId) : '';

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <DaoTabsList tabs={tabs} project={project} user={user} />

      <DaoTabPanel value="actions">
        {!isValidationStage ? (
          <NoActionPanel project={project} user={user} onOpenTab={setActiveTab} />
        ) : (
          // The documents to consult sit beside the decision they gate
          <ActionPanel
            title="Examiner et valider le DAO"
            instruction="Consultez les pièces requises, vérifiez le dossier, puis validez-le ou demandez des révisions."
            onOpenDocuments={() => setActiveTab('dao')}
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
            blockedReason={blockedReason}
            blockedId="ce-decision-blocked"
            stickyActions
            aside={
              <ConsultationChecklist
                projectId={project.id || ''}
                stage={PROJECT_STAGES.VALIDATION_CE}
                documents={documents || []}
                loadFailed={documentsLoadFailed}
              />
            }
            actions={
              <>
                <ActionDialogWithDate
                  triggerButton={
                    <Button
                      variant="outline"
                      disabled={!!blockedReason}
                      aria-describedby={blockedReason ? 'ce-decision-blocked' : undefined}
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
                      disabled={!!blockedReason}
                      aria-describedby={blockedReason ? 'ce-decision-blocked' : undefined}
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
            <DecisionSummary project={project} />
          </ActionPanel>
        )}
      </DaoTabPanel>

      <DaoTabPanel value="dao">
        <DaoDetails project={project} user={user} canEditDocuments={isValidationStage} />
      </DaoTabPanel>

      <DaoTabPanel value="timeline">
        <ProvisionalTimeline project={project} />
      </DaoTabPanel>

      {canViewHistory && (
        <DaoTabPanel value="history">
          <HistoryLog history={project.history} markets={project.markets} />
        </DaoTabPanel>
      )}
    </Tabs>
  );
}
