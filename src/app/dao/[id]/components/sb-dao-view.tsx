'use client';

import type { Document, Project, User } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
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
import { DaoDocumentsTab } from './dao-documents-tab';
import { ConsultationChecklist } from './consultation-checklist';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { checkPhaseGating, documentsTodoCount, gateBlockedReason } from '@/lib/phase-gating';
import { DecisionSummary } from './decision-summary';
import { useDocumentStore } from '@/stores/document-store';
import { ProvisionalTimeline } from './provisional-timeline';
import { hasUserPermission } from '@/lib/user-permissions';
import { useDaoReviews } from '@/hooks/use-dao-reviews';
import { forwardBlockedByReviews } from '@/lib/document-review';
import { logger } from '@/lib/logger';
import { Reference } from '@/components/shared/dao-table-cells';

interface SbDaoViewProps {
  project: Project;
  user: User;
}

export default function SbDaoView({ project, user }: SbDaoViewProps) {
  const { updateProject } = useProjectStore();
  const { addNotification } = useNotificationStore();

  const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
  const tabs: DaoTab[] = canViewHistory
    ? ['actions', 'documents', 'dao', 'timeline', 'history']
    : ['actions', 'documents', 'dao', 'timeline'];
  const [activeTab, setActiveTab] = useDaoTab(tabs);
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();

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
  // the dossier came without its documents: until the fetch answers, the gate would judge an empty list
  const [documentsFetched, setDocumentsFetched] = useState(false);
  const documentsLoading = isEstimationStage && documents.length === 0 && !documentsFetched && !documentsLoadFailed;
  useEffect(() => {
    const daoId = project.id || '';
    if (!isEstimationStage || !daoId || documents.length > 0) return;
    let cancelled = false;
    fetchDocuments(daoId)
      .then(() => {
        if (!cancelled) {
          setDocumentsLoadFailed(false);
          setDocumentsFetched(true);
        }
      })
      .catch(error => {
        logger.warn('Failed to load DAO documents for the estimation:', error);
        if (!cancelled) setDocumentsLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isEstimationStage, project.id, documents.length, fetchDocuments]);

  // The server refuses the estimation decision until the SB has read the required pieces (DossierPolicy,
  // VALIDATION_ESTIMATION_SB → READY_FOR_PUBLICATION): the buttons wait for the same rule, with the reason beside them
  const { getConsultedIds, loaded: readsLoaded } = useDocumentConsultation(project.id || '');
  // per-version reviews (document versions, step 5): the SB decides on the CPS and the note before either decision
  const { reviews, loading: reviewsLoading } = useDaoReviews(project.id || '', isEstimationStage);
  // reads and reviews arrive after the page: until both are known the decision stays disabled, with no reason
  // shown, rather than looking available for a moment and then switching off
  const gatesPending =
    isEstimationStage && !documentsLoadFailed && (reviewsLoading || !readsLoaded || documentsLoading);
  const uploaders = useMemo(() => new Map(documents.map(d => [d.id || '', d.uploadedBy || ''])), [documents]);
  // the « Documents » tab's hint: pieces still to read or decide on, at the stage this view decides
  // no count until the reads and reviews are known: it used to show every piece, then drop
  const documentsTodo =
    project.stage === PROJECT_STAGES.VALIDATION_ESTIMATION_SB && !gatesPending
      ? documentsTodoCount(
          documents,
          PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
          getConsultedIds(),
          reviews,
          user.id,
          uploaders
        )
      : 0;
  const estimationBlockedReason = isEstimationStage
    ? (gateBlockedReason(
        checkPhaseGating(documents, PROJECT_STAGES.VALIDATION_ESTIMATION_SB, getConsultedIds()),
        documentsLoadFailed
      ) ?? forwardBlockedByReviews(reviews, user.id, uploaders))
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

      showSuccess(
        'Engagement budgétaire approuvé',
        `Marché ${targetMarket.reference} : le Service Marché peut poursuivre la contractualisation (visa ou notification au prestataire).`
      );
      return true;
    } catch (error) {
      handleApiError(error, 'approbation de l’engagement budgétaire');
      return false;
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

      // a refusal opens no new step, so the server sends nothing: tell the SM here
      await addNotification({
        userRole: 'SM',
        actorId: user.id,
        projectId: project.id!,
        message: `Le budget pour le marché "${targetMarket.reference}" a été rejeté.`,
      });

      showSuccess(
        'Engagement budgétaire refusé',
        `Marché ${targetMarket.reference} : votre refus et son motif sont transmis au Service Marché, qui doit régulariser le marché.`
      );
      return true;
    } catch (error) {
      handleApiError(error, 'rejet de l’engagement budgétaire');
      return false;
    }
  };

  const handleValidateEstimation = async (submissionDate: Date, comments: string): Promise<boolean> => {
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

      showSuccess(
        'Estimation validée',
        'Le dossier passe au Service Marché, qui doit signer, publier puis transmettre l’appel d’offres à la commission.'
      );
      return true;
    } catch (error) {
      handleApiError(error, 'validation de l’estimation');
      return false;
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

      showSuccess(
        'Réserve enregistrée',
        'Votre réserve est transmise au Service Marché : il décide de publier malgré elle (avec une justification) ou de faire corriger le DAO.'
      );
      return true;
    } catch (error) {
      handleApiError(error, 'rejet de l’estimation');
      return false;
    }
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <DaoTabsList tabs={tabs} project={project} user={user} documentsTodo={documentsTodo} />

      <DaoTabPanel value="actions">
        {isEstimationStage ? (
          // The documents to read sit beside the decision, which waits until they are read
          <ActionPanel
            title="Valider l’estimation"
            instruction="Vérifiez l’estimation, lot par lot, au regard des pièces du dossier, puis validez-la ou émettez une réserve."
            onOpenDocuments={() => setActiveTab('documents')}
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
            blockedReason={gatesPending ? null : estimationBlockedReason}
            blockedId="sb-decision-blocked"
            stickyActions
            aside={
              <ConsultationChecklist
                projectId={project.id || ''}
                stage={PROJECT_STAGES.VALIDATION_ESTIMATION_SB}
                documents={documents}
                loadFailed={documentsLoadFailed}
                decisions={['valider l’estimation', 'émettre une réserve']}
                reviews={reviews}
                pending={reviewsLoading || documentsLoading}
                userId={user.id}
                onOpenDocuments={() => setActiveTab('documents')}
              />
            }
            actions={
              <>
                <ActionDialogWithDate
                  triggerButton={
                    <Button
                      variant="outline"
                      disabled={gatesPending || !!estimationBlockedReason}
                      aria-describedby={estimationBlockedReason && !gatesPending ? 'sb-decision-blocked' : undefined}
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
                      disabled={gatesPending || !!estimationBlockedReason}
                      aria-describedby={estimationBlockedReason && !gatesPending ? 'sb-decision-blocked' : undefined}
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
            onOpenDocuments={() => setActiveTab('documents')}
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
              {pendingBudgetMarkets.map((market, index) => {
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
                      <p className="font-semibold">
                        <Reference value={market.reference} />
                      </p>
                      <p className="break-words text-sm text-muted-foreground">
                        {marketLots
                          .map(l => l.title)
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </p>
                      <p className="text-sm">
                        <span className="text-muted-foreground">Attributaires : </span>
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
                          <Button size="sm" variant={index === 0 ? 'default' : 'outline'}>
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

      <DaoTabPanel value="documents">
        <DaoDocumentsTab project={project} user={user} canEdit={isApprovalStage || isEstimationStage} />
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
