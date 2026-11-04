'use client';

import type { Project, User, Document } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, FileText, X, MessageSquare, AlertCircle } from 'lucide-react';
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
import { HistoryLog } from '@/components/shared/history-log';
import { DaoDetails } from './dao-details';
import { ProvisionalTimeline } from './provisional-timeline';
import { hasUserPermission } from '@/lib/user-permissions';
import { useDocumentStore } from '@/stores/document-store';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { useDocumentValidation } from '@/hooks/useDocumentValidation';
import { checkPhaseGating, getPhaseGatingWarningMessage } from '@/lib/phase-gating';
import { ConsultationChecklist } from './consultation-checklist';

interface CeDaoViewProps {
  project: Project;
  user: User;
}

export default function CeDaoView({ project, user }: CeDaoViewProps) {
  const { projects: allProjects, updateProject } = useProjectStore();
  const { addNotification } = useNotificationStore();
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
  const [comments, setComments] = useState('');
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
          "Les documents n'ont pas pu être chargés : leur consultation ne peut pas être vérifiée. Veuillez recharger la page.",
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

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  // Remove the automatic marking of revisions as treated when displayed
  // This will be handled in the action handlers instead

  const handleValidate = async (submissionDate: Date) => {
    if (!passesConsultationGate()) return;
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
          message: `L'appel d'offres "${project.name}" a été validé par le CE et attend la validation de l'estimation par le SB.`,
        });
      }

      showSuccess('Validé!', "L'appel d'offres a été validé et transmis au SB pour validation de l'estimation.");
    } catch (error) {
      handleApiError(error, "validation de l'appel d'offres");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestRevisions = async (submissionDate: Date) => {
    if (!comments) {
      const errorDetails = handleApiError(
        new Error('Les commentaires sont obligatoires pour une demande de révision.'),
        'validation de formulaire'
      );
      showErrorWithoutTitle(errorDetails.userMessage);
      return;
    }
    if (!passesConsultationGate()) return;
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
          message: `La CE demande des révisions pour l'appel d'offres "${project.name}".`,
        });
      }

      showSuccess('Révisions Demandées', 'Le projet a été retourné au Service Marché pour traitement.');
    } catch (error) {
      handleApiError(error, "demande de révisions pour l'appel d'offres");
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
      <DaoTabsList tabs={tabs} />

      <DaoTabPanel value="actions">
        {!isValidationStage ? (
          <Card>
            <CardHeader>
              <CardTitle>Accès non requis</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">Votre intervention n'est pas requise à ce stade du projet.</p>
            </CardContent>
          </Card>
        ) : (
          // The documents to consult sit beside the decision they gate
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
            <Card className="overflow-hidden shadow-lg bg-card/50 backdrop-blur-sm">
              <CardHeader className="pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <MessageSquare className="h-5 w-5 text-primary" />
                  </div>
                  <div className="space-y-1">
                    <CardTitle className="text-xl font-bold">Votre Décision</CardTitle>
                    <CardDescription>Validez l'appel d'offres ou demandez des révisions.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-info/5 border border-info/30 rounded-lg p-4 flex items-start gap-4 mb-4">
                  <div className="p-2 bg-info/10 rounded-full flex-shrink-0">
                    <FileText className="h-5 w-5 text-info" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-semibold text-info-text text-sm">Gestion des Documents</h4>
                    <p className="text-xs text-info-text mt-1">
                      Vous pouvez consulter ou ajouter des documents avant de valider.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-info/40 text-info-text hover:bg-info/10 hover:text-info-text"
                    onClick={() => setActiveTab('dao')}
                  >
                    Gérer les documents
                  </Button>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="comments" className="text-sm font-semibold flex items-center justify-between">
                    <span>Commentaires / Remarques</span>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold bg-muted px-1.5 py-0.5 rounded">
                      Obligatoire pour les révisions
                    </span>
                  </Label>
                  <Textarea
                    id="comments"
                    placeholder="Laissez vos commentaires ici... Vos remarques seront transmises au Service Marché."
                    className="min-h-[120px] resize-none transition-all focus:ring-4 focus:ring-primary/10 border-muted-foreground/20"
                    value={comments}
                    onChange={e => setComments(e.target.value)}
                    disabled={isLoading}
                  />
                  {!comments && (
                    <div className="flex items-center gap-1.5 text-xs text-warning-text font-medium">
                      <AlertCircle className="h-3.5 w-3.5" />
                      <span>Saisissez un commentaire pour demander des révisions</span>
                    </div>
                  )}
                </div>
              </CardContent>
              <CardFooter className="flex flex-row justify-end gap-4 pt-6 bg-secondary/5 border-t">
                <ActionDialogWithDate
                  triggerButton={
                    <Button className="h-11 font-bold shadow-sm" variant="success" loading={isLoading}>
                      <Check className="mr-2 h-5 w-5" />
                      Valider l'Appel d'Offres
                    </Button>
                  }
                  title="Confirmer la validation ?"
                  description="L'appel d'offres sera validé et transmis au Service Budget pour la validation de l'estimation. Cette action est irréversible."
                  onConfirm={handleValidate}
                  lastActionDate={lastActionDate}
                  isLoading={isLoading}
                />

                <ActionDialogWithDate
                  triggerButton={
                    <Button
                      variant="destructive"
                      className="h-11 font-bold shadow-sm"
                      disabled={!comments}
                      loading={isLoading}
                    >
                      <X className="mr-2 h-5 w-5" />
                      Demander des Révisions
                    </Button>
                  }
                  title="Demander des révisions ?"
                  description="Le projet sera retourné au Service Marché avec vos commentaires. Assurez-vous que vos remarques sont claires et complètes."
                  onConfirm={handleRequestRevisions}
                  lastActionDate={lastActionDate}
                  isLoading={isLoading}
                  confirmButtonVariant="destructive"
                />
              </CardFooter>
            </Card>
            <ConsultationChecklist
              projectId={project.id || ''}
              stage={PROJECT_STAGES.VALIDATION_CE}
              documents={documents || []}
              loadFailed={documentsLoadFailed}
            />
          </div>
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
