'use client';

import type { Document, Project, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, Check, FileText, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { useAuthStore } from '@/stores/auth-store';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { toApiDate } from '@/lib/formatDateTime';
import { Tabs } from '@/components/ui/tabs';
import { DaoTabPanel, DaoTabsList, useDaoTab, type DaoTab } from './dao-tabs';
import { HistoryLog } from '@/components/shared/history-log';
import { DaoDetails } from './dao-details';
import { ConsultationChecklist } from './consultation-checklist';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { checkPhaseGating, gateBlockedReason } from '@/lib/phase-gating';
import { DecisionSummary } from './decision-summary';
import { useDocumentStore } from '@/stores/document-store';
import { ProvisionalTimeline } from './provisional-timeline';
import { hasUserPermission } from '@/lib/user-permissions';

interface SbDaoViewProps {
  project: Project;
  user: User;
}

export default function SbDaoView({ project, user }: SbDaoViewProps) {
  const { updateProject } = useProjectStore();
  const { addNotification } = useNotificationStore();
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const { allUsers } = useAuthStore();

  const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
  const [sbComments, setSbComments] = useState('');
  const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
  const tabs: DaoTab[] = canViewHistory ? ['actions', 'dao', 'timeline', 'history'] : ['actions', 'dao', 'timeline'];
  const [activeTab, setActiveTab] = useDaoTab(tabs);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  // Get markets that need SB budget approval (ST signed, not yet budget approved)
  const pendingBudgetMarkets =
    project.markets?.filter(
      m => m.stage === PROJECT_STAGES.CONTRACTING && m.contract?.signedByST && !m.contract.budgetApproved
    ) || [];
  const isApprovalStage = pendingBudgetMarkets.length > 0;

  // SB estimation validation step (Préparation phase, after CE validation)
  const isEstimationStage = project.stage === PROJECT_STAGES.VALIDATION_ESTIMATION_SB;

  // The tender documents the estimation is read from, listed beside the decision (as the SM and CE views do)
  const fetchDocuments = useDocumentStore(state => state.fetchDocuments);
  const storedDocuments = useDocumentStore(state => state.getDocuments(project.id || ''));
  const documents = useMemo<Document[]>(() => {
    const projectDocuments = project.dao.documents;
    return Array.isArray(projectDocuments) && projectDocuments.length > 0 ? projectDocuments : storedDocuments;
  }, [project.dao.documents, storedDocuments]);
  const [documentsLoadFailed, setDocumentsLoadFailed] = useState(false);
  useEffect(() => {
    const daoId = project.id || '';
    if (!isEstimationStage || !daoId || documents.length > 0) return;
    let cancelled = false;
    fetchDocuments(daoId)
      .then(() => {
        if (!cancelled) setDocumentsLoadFailed(false);
      })
      .catch(error => {
        console.warn('Failed to load DAO documents for the estimation:', error);
        if (!cancelled) setDocumentsLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isEstimationStage, project.id, documents.length, fetchDocuments]);

  // The server refuses the estimation decision until the SB has read the required pieces (DossierPolicy,
  // VALIDATION_ESTIMATION_SB → READY_FOR_PUBLICATION): the buttons wait for the same rule, with the reason beside them
  const { getConsultedIds } = useDocumentConsultation(project.id || '');
  const estimationBlockedReason = isEstimationStage
    ? gateBlockedReason(
        checkPhaseGating(documents, PROJECT_STAGES.VALIDATION_ESTIMATION_SB, getConsultedIds()),
        documentsLoadFailed
      )
    : null;
  const passesConsultationGate = (): boolean => {
    if (!estimationBlockedReason) return true;
    toast({ title: 'Avertissement', description: estimationBlockedReason, duration: 10000 });
    return false;
  };

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  const handleApprove = async (submissionDate: Date, marketId: string): Promise<boolean> => {
    const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
    if (!targetMarket?.contract) return false;

    setIsLoading(true);
    try {
      // Update the specific market's contract
      const updatedMarkets = project.markets!.map(m => {
        if (m.id === marketId || m.reference === marketId) {
          return {
            ...m,
            contract: { ...m.contract!, budgetApproved: true },
          };
        }
        return m;
      });

      const updatedProject: Project = {
        ...project,
        markets: updatedMarkets,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.BUDGET_APPROVED,
            stage: targetMarket.stage,
            marketId: targetMarket.id,
          },
        ],
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'SM',
        actorId: user.id,
        projectId: project.id!,
        message: `Le budget pour le marché "${targetMarket.reference}" a été approuvé.`,
      });

      showSuccess('Approuvé!', `L’engagement budgétaire pour ${targetMarket.reference} a été approuvé.`);
      return true;
    } catch (error) {
      handleApiError(error, "approbation de l’engagement budgétaire");
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleReject = async (submissionDate: Date, marketId: string, comments: string): Promise<boolean> => {
    if (!comments) {
      const errorDetails = handleApiError(
        new Error('Les commentaires sont obligatoires pour un rejet.'),
        'validation de formulaire'
      );
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
      return false;
    }

    const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
    if (!targetMarket?.contract) return false;

    setIsLoading(true);
    try {
      // Update the specific market's contract
      const updatedMarkets = project.markets!.map(m => {
        if (m.id === marketId || m.reference === marketId) {
          return {
            ...m,
            contract: { ...m.contract!, budgetApproved: false, budgetRejectionReason: comments },
          };
        }
        return m;
      });

      const updatedProject: Project = {
        ...project,
        markets: updatedMarkets,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.BUDGET_REJECTED,
            details: comments,
            stage: targetMarket.stage,
            marketId: targetMarket.id,
          },
        ],
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'SM',
        actorId: user.id,
        projectId: project.id!,
        message: `Le budget pour le marché "${targetMarket.reference}" a été rejeté.`,
      });

      showSuccess('Rejeté', `L’engagement budgétaire pour ${targetMarket.reference} a été rejeté.`);
      return true;
    } catch (error) {
      handleApiError(error, "rejet de l’engagement budgétaire");
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleValidateEstimation = async (submissionDate: Date, comments: string): Promise<boolean> => {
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
          stage: PROJECT_STAGES.READY_FOR_PUBLICATION,
          revisions: updatedRevisions,
        },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.DAO_ESTIMATION_VALIDATED_SB,
            details: comments || undefined,
            stage: PROJECT_STAGES.READY_FOR_PUBLICATION,
          },
        ],
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'SM',
        actorId: user.id,
        projectId: project.id!,
        message: `L’estimation de l’appel d’offres "${project.name}" a été validée par le SB. Prêt pour publication.`,
      });

      showSuccess('Validé!', "L’estimation a été validée. L’appel d’offres est transmis au SM pour publication.");
      return true;
    } catch (error) {
      handleApiError(error, "validation de l’estimation");
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleRejectEstimation = async (submissionDate: Date, comments: string): Promise<boolean> => {
    if (!comments) {
      const errorDetails = handleApiError(
        new Error('Les commentaires sont obligatoires pour un rejet.'),
        'validation de formulaire'
      );
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
      return false;
    }
    if (!passesConsultationGate()) return false;
    setIsLoading(true);
    try {
      // Advisory reject: the DAO still moves to the SM for publication. The SB's
      // objection is recorded via a history entry + a revision note, so the SM
      // can see it (in the publication banner) and decide whether to proceed anyway.
      const updatedProject: Project = {
        ...project,
        dao: {
          ...project.dao,
          stage: PROJECT_STAGES.READY_FOR_PUBLICATION,
          revisions: [
            ...(project.dao.revisions || []),
            { userId: user.id, from: 'SB' as const, comment: comments, date: new Date(), treated: false },
          ],
        },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(submissionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.DAO_ESTIMATION_REJECTED_SB,
            details: comments,
            stage: PROJECT_STAGES.READY_FOR_PUBLICATION,
          },
        ],
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'SM',
        actorId: user.id,
        projectId: project.id!,
        message: `Le SB a émis une réserve sur l’estimation de l’appel d’offres "${project.name}". À examiner avant publication.`,
      });

      showSuccess('Réserve enregistrée', "La réserve du SB sur l’estimation a été transmise au SM pour décision.");
      return true;
    } catch (error) {
      handleApiError(error, "rejet de l’estimation");
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <DaoTabsList tabs={tabs} />

      <DaoTabPanel value="actions">
        {isEstimationStage ? (
          // The documents to read sit beside the decision, which waits until they are read
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(32rem,42rem)]">
            <Card className="overflow-hidden shadow-lg bg-card backdrop-blur-sm">
              <CardHeader className="pb-4">
                <CardTitle className="text-xl font-semibold">Validation de l’Estimation</CardTitle>
                <CardDescription>
                  Validez l’estimation ou émettez une réserve. Dans les deux cas, l’appel d’offres est transmis au
                  Service Marché, qui décide de la suite.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <DecisionSummary project={project} title="L’estimation à valider" />
                {estimationBlockedReason && (
                  <p id="sb-decision-blocked" role="status" className="flex items-center gap-2 text-sm font-medium text-warning-text">
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {estimationBlockedReason}
                  </p>
                )}
              </CardContent>
              <CardFooter className="sticky bottom-0 z-10 flex flex-row flex-wrap justify-end gap-4 rounded-b-lg bg-muted pt-6 border-t">
                <ActionDialogWithDate
                  triggerButton={
                    <Button
                      className="h-11 font-semibold shadow-sm"
                      variant="success"
                      disabled={!!estimationBlockedReason}
                      aria-describedby={estimationBlockedReason ? 'sb-decision-blocked' : undefined}
                    >
                      <Check className="mr-2 h-5 w-5" />
                      Valider l’estimation
                    </Button>
                  }
                  title="Valider l’estimation ?"
                  description="L’estimation sera validée et l’appel d’offres transmis au Service Marché pour publication."
                  comment={{
                    label: 'Observations (facultatif)',
                    hint: 'Transmises au Service Marché avec votre validation.',
                  }}
                  draftId={`sb-validate:${project.id}`}
                  onConfirm={handleValidateEstimation}
                  lastActionDate={lastActionDate}
                  confirmButtonText="Valider l’estimation"
                />
                <ActionDialogWithDate
                  triggerButton={
                    <Button
                      variant="destructive"
                      className="h-11 font-semibold shadow-sm"
                      disabled={!!estimationBlockedReason}
                      aria-describedby={estimationBlockedReason ? 'sb-decision-blocked' : undefined}
                    >
                      <X className="mr-2 h-5 w-5" />
                      Émettre une réserve
                    </Button>
                  }
                  title="Émettre une réserve sur l’estimation ?"
                  description="Votre réserve est transmise au Service Marché, qui décidera de publier ou non l’appel d’offres."
                  comment={{
                    label: 'Motif de la réserve',
                    hint: 'Chiffrez si possible l’écart constaté (lot, montant).',
                    required: true,
                  }}
                  draftId={`sb-reserve:${project.id}`}
                  onConfirm={handleRejectEstimation}
                  lastActionDate={lastActionDate}
                  confirmButtonVariant="destructive"
                  confirmButtonText="Émettre la réserve"
                />
              </CardFooter>
            </Card>
            <ConsultationChecklist
              projectId={project.id || ''}
              stage={PROJECT_STAGES.VALIDATION_ESTIMATION_SB}
              documents={documents}
              loadFailed={documentsLoadFailed}
              decisions={['valider l’estimation', 'émettre une réserve']}
            />
          </div>
        ) : !isApprovalStage ? (
          <Card>
            <CardHeader>
              <CardTitle>Accès non requis</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">Votre intervention n’est pas requise à ce stade du projet.</p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Marchés en attente d’Approbation</CardTitle>
              <CardDescription>
                {pendingBudgetMarkets.length} marché(s) en attente de votre approbation budgétaire.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-info-subtle border border-info-border rounded-lg p-4 flex items-start gap-4 mb-4">
                <div className="p-2 bg-info-subtle rounded-full flex-shrink-0">
                  <FileText className="h-5 w-5 text-info" />
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-info-text text-sm">Gestion des documents</h4>
                  <p className="text-xs text-info-text mt-1">
                    Vous pouvez consulter ou ajouter des documents avant l’approbation.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-info-border text-info-text hover:bg-info-subtle hover:text-info-text"
                  onClick={() => setActiveTab('dao')}
                >
                  Gérer les documents
                </Button>
              </div>
              {pendingBudgetMarkets.map(market => {
                // Fallback to using market.lots if lotIds is not present
                const marketLots =
                  market.lots || project.dao.lots.filter(lot => (market as any).lotIds?.includes(lot.id!));
                const awardedCompanies = Array.from(
                  new Set(
                    marketLots.map(lot => {
                      const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                      return bid?.companyName || 'N/A';
                    })
                  )
                ).join(', ');

                return (
                  <div key={market.id || market.reference} className="p-4 border rounded-lg space-y-3">
                    <div>
                      <p className="font-medium">{market.reference}</p>
                      <p className="text-sm text-muted-foreground">{marketLots.map(l => l.title).join(', ')}</p>
                      <p className="text-sm text-muted-foreground">Attributaire(s): {awardedCompanies}</p>
                    </div>
                    <div className="flex gap-2">
                      <ActionDialogWithDate
                        triggerButton={
                          <Button size="sm" variant="success">
                            <Check className="mr-2 h-4 w-4" />
                            Approuver
                          </Button>
                        }
                        title={`Approuver ${market.reference} ?`}
                        description="Vous êtes sur le point d’approuver l’engagement budgétaire pour ce marché."
                        onConfirm={date => handleApprove(date, (market.id || market.reference)!)}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                      />
                      <ActionDialogWithDate
                        triggerButton={
                          <Button size="sm" variant="destructive">
                            <X className="mr-2 h-4 w-4" />
                            Rejeter
                          </Button>
                        }
                        title={`Rejeter ${market.reference} ?`}
                        description="L’engagement budgétaire sera rejeté et le motif transmis au Service Marché."
                        comment={{ label: 'Motif du rejet', required: true }}
                        draftId={`sb-budget-reject:${market.id || market.reference}`}
                        onConfirm={(date, comment) => handleReject(date, (market.id || market.reference)!, comment)}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                        confirmButtonVariant="destructive"
                        confirmButtonText="Confirmer le rejet"
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
      </DaoTabPanel>

      <DaoTabPanel value="dao">
        <DaoDetails project={project} user={user} canEditDocuments={isApprovalStage || isEstimationStage} />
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
