'use client';

import type { Document, Project, User } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';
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
import { NoActionPanel } from './no-action-panel';
import { ActionPanel } from './action-panel';
import { awaitsSbBudget } from '@/lib/task-inbox';
import { formatMAD } from '@/lib/format-amount';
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
  // Same rule as the inbox and the tab's "à vous" dot: after the ST's signature and the SM's approval
  const pendingBudgetMarkets = project.markets?.filter(awaitsSbBudget) || [];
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
      <DaoTabsList tabs={tabs} project={project} user={user} />

      <DaoTabPanel value="actions">
        {isEstimationStage ? (
          // The documents to read sit beside the decision, which waits until they are read
          <ActionPanel
            title="Valider l’estimation"
            instruction="Vérifiez l’estimation, lot par lot, au regard des pièces du dossier, puis validez-la ou émettez une réserve."
            onOpenDocuments={() => setActiveTab('dao')}
            outcomes={[
              {
                when: 'Si vous validez',
                then: 'le dossier passe au Service Marché, qui le signe et le publie.',
              },
              {
                when: 'Si vous émettez une réserve',
                then: 'le dossier passe aussi au Service Marché, qui décide de publier ou non ; s’il publie malgré tout, il doit le justifier et vous en êtes informé.',
              },
            ]}
            blockedReason={estimationBlockedReason}
            blockedId="sb-decision-blocked"
            stickyActions
            aside={
              <ConsultationChecklist
                projectId={project.id || ''}
                stage={PROJECT_STAGES.VALIDATION_ESTIMATION_SB}
                documents={documents}
                loadFailed={documentsLoadFailed}
                decisions={['valider l’estimation', 'émettre une réserve']}
              />
            }
            actions={
              <>
                <ActionDialogWithDate
                  triggerButton={
                    <Button
                      variant="outline"
                      disabled={!!estimationBlockedReason}
                      aria-describedby={estimationBlockedReason ? 'sb-decision-blocked' : undefined}
                    >
                      <X aria-hidden="true" />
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
                <ActionDialogWithDate
                  triggerButton={
                    <Button
                      disabled={!!estimationBlockedReason}
                      aria-describedby={estimationBlockedReason ? 'sb-decision-blocked' : undefined}
                    >
                      <Check aria-hidden="true" />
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
              </>
            }
          >
            <DecisionSummary project={project} title="L’estimation à valider" />
          </ActionPanel>
        ) : !isApprovalStage ? (
          <NoActionPanel project={project} user={user} onOpenTab={setActiveTab} />
        ) : (
          <ActionPanel
            title={
              pendingBudgetMarkets.length > 1
                ? `Approuver l’engagement budgétaire de ${pendingBudgetMarkets.length} marchés`
                : 'Approuver l’engagement budgétaire'
            }
            instruction="Chaque marché ci-dessous est signé et approuvé : engagez son budget ou rejetez-le avec un motif."
            onOpenDocuments={() => setActiveTab('dao')}
            outcomes={[
              {
                when: 'Si vous approuvez',
                then: 'le Service Marché poursuit la contractualisation du marché (visa si requis, notification au titulaire, ordre de service).',
              },
              {
                when: 'Si vous rejetez',
                then: 'le motif est transmis au Service Marché, qui doit reprendre le marché.',
              },
            ]}
          >
            <ul className="space-y-3" aria-label="Marchés à approuver">
              {pendingBudgetMarkets.map(market => {
                // Fallback to using market.lots if lotIds is not present
                const marketLots =
                  market.lots || project.dao.lots.filter(lot => (market as any).lotIds?.includes(lot.id!));
                const awardedCompanies = Array.from(
                  new Set(
                    marketLots.map(lot => {
                      const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                      return bid?.companyName || '—';
                    })
                  )
                ).join(', ');
                const total = marketLots.reduce((sum, lot) => {
                  const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                  return sum + (typeof bid?.amount === 'number' ? bid.amount : 0);
                }, 0);

                return (
                  <li
                    key={market.id || market.reference}
                    className="flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold">{market.reference}</p>
                      <p className="break-words text-sm text-muted-foreground">
                        {marketLots
                          .map(l => l.title)
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </p>
                      <p className="text-sm">
                        <span className="text-muted-foreground">Attributaire(s) : </span>
                        {awardedCompanies || '—'}
                      </p>
                      {total > 0 && (
                        <p className="text-sm">
                          <span className="text-muted-foreground">Montant attribué : </span>
                          <span className="font-semibold tabular-nums">{formatMAD(total)}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row">
                      <ActionDialogWithDate
                        triggerButton={
                          <Button size="sm" variant="outline">
                            <X aria-hidden="true" />
                            Rejeter
                          </Button>
                        }
                        title={`Rejeter ${market.reference} ?`}
                        description="L’engagement budgétaire sera rejeté et le motif transmis au Service Marché."
                        comment={{ label: 'Motif du rejet', required: true }}
                        draftId={`sb-budget-reject:${market.id || market.reference}`}
                        onConfirm={(date, comment) => handleReject(date, (market.id || market.reference)!, comment)}
                        lastActionDate={lastActionDate}
                        confirmButtonVariant="destructive"
                        confirmButtonText="Rejeter le marché"
                      />
                      <ActionDialogWithDate
                        triggerButton={
                          <Button size="sm">
                            <Check aria-hidden="true" />
                            Approuver
                          </Button>
                        }
                        title={`Approuver ${market.reference} ?`}
                        description="L’engagement budgétaire de ce marché sera approuvé ; le dossier poursuit sa contractualisation."
                        onConfirm={date => handleApprove(date, (market.id || market.reference)!)}
                        lastActionDate={lastActionDate}
                        confirmButtonVariant="success"
                        confirmButtonText="Approuver le marché"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </ActionPanel>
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
