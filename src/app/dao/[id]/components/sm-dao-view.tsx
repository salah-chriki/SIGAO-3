'use client';

import { toApiDate } from '@/lib/formatDateTime';
import { usePasswordStatus } from '@/hooks/use-password-status';
import { useState, useMemo, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Tabs } from '@/components/ui/tabs';
import { DaoTabPanel, DaoTabsList, useDaoTab, type DaoTab } from './dao-tabs';
import { currentOwners } from './dao-status-strip';
import type { Project, User, ProjectStage, Document } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ProvisionalTimeline } from './provisional-timeline';
import { useDocumentStore } from '@/stores/document-store';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingRegion } from '@/components/ui/loading-skeletons';
import { PROJECT_STAGES, HISTORY_ACTIONS, CE_FULL_NAME } from '@/lib/organization';
import { HistoryLog } from '@/components/shared/history-log';
import { DaoDetails } from './dao-details';
import { DaoDocumentsTab } from './dao-documents-tab';
import { hasUserPermission } from '@/lib/user-permissions';
import { useDaoReviews } from '@/hooks/use-dao-reviews';
import { forwardBlockedByReviews, returnBlockedByReviews } from '@/lib/document-review';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { useDocumentValidation } from '@/hooks/useDocumentValidation';
import {
  checkPhaseGating,
  documentsTodoCount,
  gateBlockedReason,
  getPhaseGatingWarningMessage,
} from '@/lib/phase-gating';
import { ConsultationChecklist } from './consultation-checklist';
import { DecisionSummary } from './decision-summary';
import { NoActionPanel } from './no-action-panel';
import { ActionPanel, RemarkResponseNote, ReturnedRemarks, type ActionOutcome } from './action-panel';
import { latestRemarkResponse, responseDetails } from '@/lib/remark-responses';
import { mapCategoryToFrontend } from '@/lib/document-category-mapping';
import { logger } from '@/lib/logger';

// Placeholder of a lazily loaded action panel, at its usual height; held back briefly like every loading state
const panelSkeleton = (height: string) =>
  function PanelSkeleton() {
    return (
      <LoadingRegion label="Chargement des actions">
        <Skeleton className={height} />
      </LoadingRegion>
    );
  };

// Dynamic imports for action components
const ValidationActions = dynamic(() => import('./sm-dao-actions/validation-actions').then(m => m.ValidationActions), {
  loading: panelSkeleton('h-24'),
});
const PublicationActions = dynamic(
  () => import('./sm-dao-actions/publication-actions').then(m => m.PublicationActions),
  { loading: panelSkeleton('h-32') }
);
const BiddingActions = dynamic(() => import('./sm-dao-actions/bidding-actions').then(m => m.BiddingActions), {
  loading: panelSkeleton('h-24'),
});
const NewAwardActions = dynamic(() => import('./sm-dao-actions/new-award-actions').then(m => m.NewAwardActions), {
  loading: panelSkeleton('h-24'),
});
const ContractingActions = dynamic(
  () => import('./sm-dao-actions/contracting-actions').then(m => m.ContractingActions),
  { loading: panelSkeleton('h-48') }
);
const ExecutionActions = dynamic(() => import('./sm-dao-actions/execution-actions').then(m => m.ExecutionActions), {
  loading: panelSkeleton('h-24'),
});
const LiquidationActions = dynamic(
  () => import('./sm-dao-actions/liquidation-actions').then(m => m.LiquidationActions),
  { loading: panelSkeleton('h-24') }
);

interface SmDaoViewProps {
  project: Project;
  user: User;
}

export default function SmDaoView({ project, user }: SmDaoViewProps) {
  // Check password status
  usePasswordStatus();

  const { updateProject } = useProjectStore(state => ({
    updateProject: state.updateProject,
  }));
  const { addNotification } = useNotificationStore();
  const fetchDocuments = useDocumentStore(state => state.fetchDocuments);
  const storedDocuments = useDocumentStore(state => state.getDocuments(project.id || ''));

  const [comments, setComments] = useState('');
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  const [isActionLoading, setIsActionLoading] = useState(false);
  const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
  const tabs: DaoTab[] = canViewHistory
    ? ['actions', 'documents', 'dao', 'timeline', 'history']
    : ['actions', 'documents', 'dao', 'timeline'];
  const [activeTab, setActiveTab] = useDaoTab(tabs);
  // The SM's own pending task (the inbox rules), named in the Action card's title
  const myTask = useMemo(() => currentOwners(project).find(owner => owner.role === user.role), [project, user.role]);

  // Document consultation and validation hooks (must be at top level)
  const { getConsultedIds } = useDocumentConsultation(project.id || '');
  const { getAllValidations } = useDocumentValidation(project.id || '');

  // Local documents state kept in sync with EditableDaoDocuments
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
        logger.warn('Failed to prefetch DAO documents for gating:', error);
        if (!cancelled) setDocumentsLoadFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [project.id, project.dao.documents, storedDocuments, fetchDocuments]);

  // The validation gate, shown before the click: "Transmettre" and "Retourner" wait until it passes
  const validationBlockedReason =
    project.stage === PROJECT_STAGES.EXAMEN_SM
      ? gateBlockedReason(
          checkPhaseGating(documents || [], PROJECT_STAGES.EXAMEN_SM, getConsultedIds()),
          documentsLoadFailed
        )
      : null;
  // per-version reviews (document versions, step 5): the same rules the server applies to the move
  const { reviews } = useDaoReviews(project.id || '', project.stage === PROJECT_STAGES.EXAMEN_SM);
  const uploaders = useMemo(() => new Map((documents || []).map(d => [d.id || '', d.uploadedBy || ''])), [documents]);
  const forwardReviewReason = forwardBlockedByReviews(reviews, user.id, uploaders);
  const returnReviewReason = returnBlockedByReviews(reviews);
  // the « Documents » tab's hint: pieces still to read or decide on, at the stage this view decides
  const documentsTodo =
    project.stage === PROJECT_STAGES.EXAMEN_SM
      ? documentsTodoCount(documents || [], PROJECT_STAGES.EXAMEN_SM, getConsultedIds(), reviews, user.id, uploaders)
      : 0;

  const isExamenSmStage = project.stage === PROJECT_STAGES.EXAMEN_SM;
  const isReadyToPublish = project.stage === PROJECT_STAGES.READY_FOR_PUBLICATION;
  const isBiddingStage = project.stage === PROJECT_STAGES.TENDERING;
  const isAwardStage = project.stage === PROJECT_STAGES.AWARDING;
  const isContractingStage = project.stage === PROJECT_STAGES.CONTRACTING;
  const isExecutionPhase = project.stage
    ? ([PROJECT_STAGES.EXECUTION, PROJECT_STAGES.RECEPTION] as ProjectStage[]).includes(project.stage)
    : false;
  const isLiquidationStage = project.stage === PROJECT_STAGES.LIQUIDATION;
  const revisions = project.dao.revisions?.filter(r => r.from === 'CE') || [];
  // Get the latest CE revision for displaying the alert (sorted by date)
  const latestCeRevision =
    revisions.length > 0
      ? [...revisions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
      : null;
  // Transmitting again after the CE's remarks: the SM may reply to them (and the CE reads the reply)
  const answersCeRemarks = latestCeRevision !== null && latestCeRevision.treated === false;
  // The ST's reply to the SM's own remarks, when it submitted again after a return
  const stResponse = useMemo(() => latestRemarkResponse(project, 'SM'), [project]);

  /** Runs an action; true when it was recorded (the action returns false when it stopped before saving). */
  const runAction = async (action: () => Promise<unknown>): Promise<boolean> => {
    setIsActionLoading(true);
    try {
      return (await action()) !== false;
    } catch (error) {
      handleApiError(error, 'exécution de l’action');
      return false;
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleSendToCE = async (actionDate: Date, reference?: string, response?: string) => {
    return runAction(async () => {
      // Check document requirements and consultation before sending to CE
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
      const gatingCheck = checkPhaseGating(documents || [], PROJECT_STAGES.EXAMEN_SM, getConsultedIds(), validationMap);
      if (!gatingCheck.canAdvance) {
        toast({
          title: 'Avertissement',
          description: getPhaseGatingWarningMessage(gatingCheck, PROJECT_STAGES.EXAMEN_SM),
          duration: 10000,
        });
        return false;
      }

      // Require reference to be provided manually (AUTO_GENERATE temporarily disabled)
      let updatedDao = { ...project.dao };
      if (!updatedDao.reference) {
        if (!reference?.trim()) {
          throw new Error('La référence du DAO est obligatoire.');
        }
        updatedDao = {
          ...updatedDao,
          reference: reference.trim(),
        };
      }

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
          ...updatedDao,
          stage: PROJECT_STAGES.VALIDATION_CE,
          revisions: updatedRevisions,
        },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.DAO_SENT_TO_CE}${updatedDao.reference ? ` Référence: ${updatedDao.reference}` : ''}`,
            // What the SM changed after the CE's remarks, shown to the CE with the dossier
            ...(answersCeRemarks && responseDetails(response) ? { details: responseDetails(response) } : {}),
            stage: PROJECT_STAGES.VALIDATION_CE,
          },
        ],
      };
      await updateProject(updatedProject);

      showSuccess(
        'DAO transmis au Contrôle d’État',
        `Votre examen est enregistré. Le ${CE_FULL_NAME} examine maintenant le DAO ; vous serez notifié de sa décision.`
      );
    });
  };

  const handleReturnToST = async (actionDate: Date, comments: string) => {
    return runAction(async () => {
      if (!comments) {
        throw new Error('Les commentaires sont obligatoires.');
      }

      // SM must consult the required documents before returning the DAO to ST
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
      const gatingCheck = checkPhaseGating(documents || [], PROJECT_STAGES.EXAMEN_SM, getConsultedIds(), validationMap);
      if (!gatingCheck.canAdvance) {
        toast({
          title: 'Avertissement',
          description: getPhaseGatingWarningMessage(gatingCheck, PROJECT_STAGES.EXAMEN_SM),
          duration: 10000,
        });
        return false;
      }

      const updatedProject: Project = {
        ...project,
        dao: {
          ...project.dao,
          stage: PROJECT_STAGES.ELABORATION,
          revisions: [
            ...(project.dao.revisions || []),
            { userId: user.id, from: user.role, comment: comments, date: new Date(), treated: false },
          ],
        },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.DAO_RETURNED_TO_ST}`,
            details: comments,
            stage: PROJECT_STAGES.ELABORATION,
          },
        ],
      };
      await updateProject(updatedProject);

      showSuccess(
        'DAO retourné au Service Technique',
        'Vos remarques sont transmises. Le Service Technique corrige le DAO puis vous le soumet à nouveau.'
      );
    });
  };

  const handleSignDao = async (actionDate: Date) => {
    return runAction(async () => {
      const updatedProject: Project = {
        ...project,
        dao: { ...project.dao, daoSigned: true },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.DAO_SIGNED_SM,
            stage: project.stage,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        title: 'Appel d’offres signé',
        description: 'Étape suivante : publier l’appel d’offres (elle attend l’accord du DG).',
      });
    });
  };

  const handlePublishTender = async (actionDate: Date, overrideJustification?: string) => {
    return runAction(async () => {
      // Publishing over the SB's réserve: its own history code with the justification, and the SB's réserve is
      // closed (treated) by this decision (audit R6)
      const overridesSbReserve = !!overrideJustification;
      const updatedProject: Project = {
        ...project,
        dao: {
          ...project.dao,
          isPublished: true,
          revisions: overridesSbReserve
            ? (project.dao.revisions || []).map(r => (r.from === 'SB' && !r.treated ? { ...r, treated: true } : r))
            : project.dao.revisions,
        },
        history: [
          overridesSbReserve
            ? {
                timestamp: new Date(),
                actionDate: toApiDate(actionDate),
                userId: user.id,
                action: HISTORY_ACTIONS.TENDER_PUBLISHED_OVER_SB_RESERVE,
                details: overrideJustification,
                stage: project.stage,
              }
            : {
                timestamp: new Date(),
                actionDate: toApiDate(actionDate),
                userId: user.id,
                action: HISTORY_ACTIONS.TENDER_PUBLISHED,
                stage: project.stage,
              },
        ],
      };
      await updateProject(updatedProject);

      if (overridesSbReserve && project.id) {
        await addNotification({
          userRole: 'SB',
          actorId: user.id,
          projectId: project.id,
          message: `Votre réserve sur l’estimation de "${project.name}" a été examinée : le Service Marché a décidé de publier l’appel d’offres. Justification : ${overrideJustification}`,
        });
      }

      // await addNotification({
      //   userRole: 'ST',
      //   actorId: user.id,
      //   projectId: project.id!,
      //   message: `Votre DAO "${project.name}" a été publié et est maintenant en phase d'attribution.`,
      // });

      toast({
        title: 'Publication enregistrée',
        description:
          'Étape suivante : transmettre l’appel d’offres à la commission pour ouvrir la réception des offres.',
      });
    });
  };

  const handleTransmitToCommission = async (actionDate: Date) => {
    return runAction(async () => {
      const updatedProject: Project = {
        ...project,
        dao: { ...project.dao, commissionTransmission: true, stage: PROJECT_STAGES.TENDERING },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.DAO_TRANSMITTED_COMMISSION,
            // the stage the dossier enters (consultation), like every other move: tagged with the stage it left, the
            // consultation never appeared in the tracker and the bid window counted as « Prêt à publier »
            stage: PROJECT_STAGES.TENDERING,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        title: 'Transmis à la commission',
        description: 'Le dossier passe à l’étape « Appel d’offres ». Clôturez-le à l’ouverture des plis.',
      });
    });
  };

  const handleEndBidding = async (actionDate: Date) => {
    return runAction(async () => {
      const updatedProject: Project = {
        ...project,
        dao: { ...project.dao, stage: PROJECT_STAGES.AWARDING },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS,
            stage: PROJECT_STAGES.AWARDING,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        title: 'Appel d’offres clôturé',
        description: 'Le dossier passe à l’attribution : attribuez chaque lot ou déclarez-le infructueux.',
      });
    });
  };

  const handleHolderSignature = async (actionDate: Date, marketId: string, providedReference?: string) => {
    // by id or reference, like every other market handler (this one used to match the id only)
    const isTarget = (m: { id?: string; reference?: string }) => m.id === marketId || m.reference === marketId;
    const targetMarket = project.markets?.find(isTarget);
    if (!targetMarket) return false;

    return runAction(async () => {
      // Require reference to be provided manually (AUTO_GENERATE temporarily disabled)
      if (!providedReference?.trim() && !targetMarket.reference) {
        throw new Error('La référence du marché est obligatoire.');
      }
      const generatedReference = providedReference?.trim() || targetMarket.reference || 'AUTO_GENERATE';

      const updatedMarkets = (project.markets || []).map(m => {
        if (isTarget(m)) {
          if (!m.contract) {
            return { ...m, reference: generatedReference };
          }
          return {
            ...m,
            reference: generatedReference,
            contract: { ...m.contract, signedByHolder: true },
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
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.MARKET_SIGNED_HOLDER}`,
            stage: PROJECT_STAGES.CONTRACTING,
            marketId: targetMarket.id,
          },
        ],
      };
      await updateProject(updatedProject);
      // the reference just saved: the market in `project` still has the old one, which was undefined for a market
      // that got its reference at this signature
      if (project.id) {
        await addNotification({
          userRole: 'ST',
          actorId: user.id,
          projectId: project.id,
          message: `Le marché ${generatedReference} a été signé par le titulaire.`,
        });
      }
      toast({
        title: 'Signature du titulaire enregistrée',
        description: `Marché ${generatedReference} : il attend maintenant la signature technique du Service Technique.`,
      });
    });
  };

  const handleApproveMarket = async (actionDate: Date, marketId: string) => {
    const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
    if (!targetMarket) return false;

    return runAction(async () => {
      const updatedMarkets = (project.markets || []).map(m => {
        if (m.id === marketId || m.reference === marketId) {
          if (!m.contract) {
            return m;
          }
          return { ...m, contract: { ...m.contract, marketApproved: true } };
        }
        return m;
      });
      const updatedProject: Project = {
        ...project,
        markets: updatedMarkets,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.MARKET_APPROVED_SM}`,
            stage: PROJECT_STAGES.CONTRACTING,
            marketId: targetMarket.id,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        title: 'Marché approuvé',
        description: `Marché ${targetMarket.reference} : il attend maintenant l’engagement budgétaire du Service Budget.`,
      });
    });
  };

  const handleVisaMarket = async (actionDate: Date, marketId: string) => {
    const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
    if (!targetMarket) return false;

    return runAction(async () => {
      const updatedMarkets = (project.markets || []).map(m => {
        if (m.id === marketId || m.reference === marketId) {
          if (!m.contract) {
            return m;
          }
          return { ...m, contract: { ...m.contract, marketVisa: true } };
        }
        return m;
      });
      const updatedProject: Project = {
        ...project,
        markets: updatedMarkets,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.MARKET_VISA_SM}`,
            stage: PROJECT_STAGES.CONTRACTING,
            marketId: targetMarket.id,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        title: 'Visa enregistré',
        description: `Marché ${targetMarket.reference} : étape suivante, notifier l’approbation au prestataire.`,
      });
    });
  };

  const handleNotifyApproval = async (actionDate: Date, marketId: string) => {
    const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
    if (!targetMarket) return false;

    return runAction(async () => {
      const updatedMarkets = (project.markets || []).map(m => {
        if (m.id === marketId || m.reference === marketId) {
          if (!m.contract) {
            return m;
          }
          return { ...m, contract: { ...m.contract, approvalNotified: true } };
        }
        return m;
      });
      const updatedProject: Project = {
        ...project,
        markets: updatedMarkets,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER}`,
            stage: PROJECT_STAGES.CONTRACTING,
            marketId: targetMarket.id,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        title: 'Approbation notifiée',
        description: `Marché ${targetMarket.reference} : étape suivante, enregistrer la remise du marché au prestataire.`,
      });
    });
  };

  const handleConfirmMarketHandover = async (actionDate: Date, marketId: string) => {
    const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
    if (!targetMarket) return false;

    return runAction(async () => {
      const updatedMarkets = (project.markets || []).map(m => {
        if (m.id === marketId || m.reference === marketId) {
          if (!m.contract) {
            return m;
          }
          return { ...m, contract: { ...m.contract, prestataireSigned: true } };
        }
        return m;
      });
      const updatedProject: Project = {
        ...project,
        markets: updatedMarkets,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED}`,
            stage: PROJECT_STAGES.CONTRACTING,
            marketId: targetMarket.id,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        title: 'Remise confirmée',
        description: `Marché ${targetMarket.reference} : étape suivante, enregistrer le dépôt de la caution définitive.`,
      });
    });
  };

  const handleConfirmFinalGuarantee = async (actionDate: Date, marketId: string) => {
    const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
    if (!targetMarket) return false;

    return runAction(async () => {
      const updatedMarkets = (project.markets || []).map(m => {
        if (m.id === marketId || m.reference === marketId) {
          if (!m.contract) {
            return m;
          }
          return { ...m, contract: { ...m.contract, finalGuaranteeUrl: '#' } };
        }
        return m;
      });
      const updatedProject: Project = {
        ...project,
        markets: updatedMarkets,
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.FINAL_GUARANTEE_CONFIRMED}`,
            stage: PROJECT_STAGES.CONTRACTING,
            marketId: targetMarket.id,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        title: 'Caution confirmée',
        description: `Marché ${targetMarket.reference} : dernière étape, notifier l’ordre de service.`,
      });
    });
  };

  const handleStartExecution = async (osNotificationDate: Date, osEffectiveDate: Date, marketId: string) => {
    const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
    if (!targetMarket) return false;

    return runAction(async () => {
      const updatedMarkets = (project.markets || []).map(m => {
        if (m.id === marketId || m.reference === marketId) {
          if (!m.contract) {
            return m;
          }
          return {
            ...m,
            stage: PROJECT_STAGES.EXECUTION as ProjectStage,
            contract: {
              ...m.contract!,
              serviceOrderUrl: '#',
              osNotificationDate: toApiDate(osNotificationDate),
              osEffectiveDate: toApiDate(osEffectiveDate),
            },
            execution: { status: 'En cours' as const },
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
            actionDate: toApiDate(osNotificationDate),
            userId: user.id,
            action: `${HISTORY_ACTIONS.SERVICE_ORDER_ISSUED}`,
            stage: PROJECT_STAGES.EXECUTION,
            marketId: targetMarket.id,
            details: `Date de notification OS: ${format(osNotificationDate, 'dd/MM/yyyy', { locale: fr })}, Date de commencement des travaux (effet de service): ${format(osEffectiveDate, 'dd/MM/yyyy', { locale: fr })}`,
          },
        ],
      };
      await updateProject(updatedProject);

      toast({
        title: 'Ordre de service enregistré',
        description: `Marché ${targetMarket.reference} : il est contractualisé. C’est la dernière étape suivie dans SIGAO.`,
      });
    });
  };

  const handleStopOrder = async (reason: string, actionDate: Date) => {
    return runAction(async () => {
      if (!project.execution) {
        throw new Error('Aucune execution associee a ce projet.');
      }
      const stopOrder = project.execution.stopOrder
        ? { ...project.execution.stopOrder, date: actionDate, reason }
        : { requestedBy: user.id, requestDate: new Date(), date: actionDate, reason };
      const updatedProject: Project = {
        ...project,
        execution: { ...project.execution, status: 'Suspendu', stopOrder },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.EXECUTION_STOP_ORDER,
            details: reason,
            stage: project.stage,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        variant: 'destructive',
        title: 'Exécution suspendue',
        description: 'Un ordre d’arrêt a été transmis au prestataire.',
      });
    });
  };

  const handleResumeOrder = async (actionDate: Date) => {
    return runAction(async () => {
      if (!project.execution) {
        throw new Error('Aucune execution associee a ce projet.');
      }
      const updatedProject: Project = {
        ...project,
        execution: { ...project.execution, status: 'En cours', resumeOrder: { date: new Date() } },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.EXECUTION_RESUME_ORDER,
            stage: project.stage,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({ title: 'Exécution reprise', description: 'Un ordre de reprise a été transmis au prestataire.' });
    });
  };

  const handleMiseEnDemeure = async (reason: string, actionDate: Date) => {
    return runAction(async () => {
      if (!project.execution) {
        throw new Error('Aucune execution associee a ce projet.');
      }
      const updatedProject: Project = {
        ...project,
        execution: { ...project.execution, status: 'En mise en demeure', miseEnDemeure: { date: new Date(), reason } },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.MISE_EN_DEMEURE,
            details: reason,
            stage: project.stage,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({
        variant: 'destructive',
        title: 'Mise en demeure envoyée',
        description: 'Le prestataire a été formellement mis en demeure.',
      });
    });
  };

  const handleInitiatePayment = async (actionDate: Date) => {
    return runAction(async () => {
      const updatedProject: Project = {
        ...project,
        stage: PROJECT_STAGES.LIQUIDATION,
        payment: { status: 'En examen SOR', paymentFileUrl: '#' },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.PAYMENT_FILE_SENT_TO_SOR,
            stage: PROJECT_STAGES.LIQUIDATION,
          },
        ],
      };
      await updateProject(updatedProject);

      if (project.id) {
        await addNotification({
          userRole: 'SOR',
          actorId: user.id,
          projectId: project.id,
          message: `Le dossier de paiement pour "${project.name}" vous a été soumis pour examen.`,
        });
      }

      toast({ title: 'Dossier transmis', description: 'Le dossier de paiement a été envoyé au Service Ordonnateur.' });
    });
  };

  const handleResubmitToSor = async (actionDate: Date) => {
    return runAction(async () => {
      const updatedProject: Project = {
        ...project,
        payment: {
          ...(project.payment || {}),
          status: 'En examen SOR',
          correctionsSubmitted: false,
          sorRemarks: '',
          tpRemarks: '',
        },
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user.id,
            action: HISTORY_ACTIONS.PAYMENT_FILE_RESUBMITTED_TO_SOR,
            stage: project.stage,
          },
        ],
      };
      await updateProject(updatedProject);

      if (project.id) {
        await addNotification({
          userRole: 'SOR',
          actorId: user.id,
          projectId: project.id,
          message: `Le dossier de paiement corrigé pour "${project.name}" vous a été resoumis.`,
        });
      }

      toast({ title: 'Dossier resoumis', description: 'Le dossier de paiement a été renvoyé au Service Ordonnateur.' });
    });
  };

  // const handleAssignReference = async (reference: string, actionDate: Date) => {
  //   await runAction(async () => {
  //     // Generate reference if not provided
  //     let referenceToUse = reference;
  //     if (!referenceToUse) {
  //       const directionAbbr = directionAbbrMap.get(project.directionId) || 'DIR';
  //       const year = new Date().getFullYear();

  //       const projectsWithRefForYearAndDirection = allProjects.filter(
  //         p => p.dao.reference?.startsWith(`DAO-`) && p.dao.reference.includes(`-${directionAbbr}-${year}`)
  //       );

  //       const orderNumber = projectsWithRefForYearAndDirection.length + 1;
  //       const paddedOrderNumber = String(orderNumber).padStart(3, '0');
  //       referenceToUse = `DAO-${paddedOrderNumber}-${directionAbbr}-${year}`;
  //     }

  //     const updatedProject: Project = {
  //       ...project,
  //       dao: {
  //         ...project.dao,
  //         reference: referenceToUse,
  //       },
  //       history: [
  //         ...project.history,
  //         {
  //           timestamp: new Date(),
  //           actionDate: toApiDate(actionDate),
  //           userId: user.id,
  //           action: `${HISTORY_ACTIONS.DAO_VALIDATED_CE} Référence assignée: ${referenceToUse}`,
  //           stage: project.stage
  //         },
  //       ]
  //     };

  //     await updateProject(updatedProject);
  //     toast({ title: 'Référence assignée !', description: `La référence ${referenceToUse} a été assignée au DAO.` });
  //   });
  // };

  const renderActions = () => {
    if (isExamenSmStage) {
      return (
        <ValidationActions
          project={project}
          handleSendToCE={handleSendToCE}
          handleReturnToST={handleReturnToST}
          blockedReason={validationBlockedReason}
          answersCeRemarks={answersCeRemarks}
          forwardBlockedReason={forwardReviewReason}
          returnBlockedReason={returnReviewReason}
        />
      );
    }
    if (isReadyToPublish) {
      return (
        <PublicationActions
          project={project}
          documents={documents}
          onGoToDocuments={() => setActiveTab('documents')}
          onDocumentAdded={document =>
            setDocuments(previous => [
              ...previous,
              { ...document, category: document.category ? mapCategoryToFrontend(document.category) : undefined },
            ])
          }
          handleTransmitToCommission={handleTransmitToCommission}
          handleSignDao={handleSignDao}
          handlePublishTender={handlePublishTender}
        />
      );
    }
    if (isBiddingStage) {
      return <BiddingActions project={project} user={user} handleEndBidding={handleEndBidding} />;
    }
    if (isAwardStage) {
      // OLD: return <AwardActions project={project} selectedBidId={selectedBidId} setSelectedBidId={setSelectedBidId} handleDeclareUnsuccessful={handleDeclareUnsuccessful} handleConfirmAward={handleConfirmAward} />;
      return <NewAwardActions project={project} />;
    }
    if (isContractingStage) {
      return (
        <ContractingActions
          project={project}
          handleHolderSignature={handleHolderSignature}
          handleApproveMarket={handleApproveMarket}
          handleVisaMarket={handleVisaMarket}
          handleNotifyApproval={handleNotifyApproval}
          handleConfirmMarketHandover={handleConfirmMarketHandover}
          handleConfirmFinalGuarantee={handleConfirmFinalGuarantee}
          handleStartExecution={handleStartExecution}
          isLoading={isActionLoading}
        />
      );
    }
    if (isExecutionPhase) {
      return (
        <ExecutionActions
          project={project}
          comments={comments}
          setComments={setComments}
          handleStopOrder={handleStopOrder}
          handleResumeOrder={handleResumeOrder}
          handleMiseEnDemeure={handleMiseEnDemeure}
        />
      );
    }
    if (isLiquidationStage) {
      return (
        <LiquidationActions
          project={project}
          handleInitiatePayment={handleInitiatePayment}
          handleResubmitToSor={handleResubmitToSor}
        />
      );
    }

    return null;
  };

  // The stages where the SM has a panel of its own; elsewhere the dossier waits on someone else (NoActionPanel)
  const smActions = renderActions();
  const ceRemarks = latestCeRevision !== null && latestCeRevision.treated === false ? latestCeRevision : null;
  const canEditDocuments =
    isExamenSmStage || isReadyToPublish || isBiddingStage || isAwardStage || isContractingStage || isLiquidationStage;

  /** The panel's words for each stage: the task, how to do it, and where each decision sends the dossier */
  const panelCopy = ((): { title: string; instruction: string; outcomes?: ActionOutcome[] } | null => {
    if (isExamenSmStage)
      return {
        title: 'Examiner le DAO',
        instruction:
          'Examinez le dossier et consultez les pièces requises, puis transmettez le DAO au CE ou retournez-le au ST.',
        outcomes: [
          {
            when: 'Si vous transmettez au CE',
            then: `le ${CE_FULL_NAME} examine le DAO, puis le Service Budget valide l’estimation ; le dossier vous revient ensuite pour la publication.`,
          },
          {
            when: 'Si vous retournez au ST',
            then: 'le Service Technique corrige le DAO avec vos remarques et vous le soumet à nouveau.',
          },
        ],
      };
    if (isReadyToPublish)
      return {
        title: 'Signer, publier et transmettre l’appel d’offres',
        instruction: 'Trois étapes, dans l’ordre. La publication attend l’accord du DG, à joindre ci-dessous.',
        outcomes: [
          {
            when: 'Une fois transmis à la commission',
            then: 'le dossier passe à l’étape « Appel d’offres » : les offres sont reçues jusqu’à ce que vous clôturiez.',
          },
        ],
      };
    if (isBiddingStage)
      return {
        title: 'Clôturer l’appel d’offres',
        instruction: 'Clôturez quand la période de soumission des offres est terminée.',
        outcomes: [
          {
            when: 'Après la clôture',
            then: 'plus aucune offre n’est reçue ; le dossier passe à l’attribution, que vous conduisez.',
          },
        ],
      };
    if (isAwardStage)
      return {
        title: 'Attribuer les lots',
        instruction: 'Attribuez chaque lot au soumissionnaire retenu, ou déclarez-le infructueux.',
        outcomes: [
          {
            when: 'Une fois les lots attribués',
            then: 'les marchés passent en contractualisation : signature du titulaire et signature technique du ST.',
          },
        ],
      };
    if (isContractingStage)
      return {
        title: myTask?.action ?? 'Suivre la contractualisation des marchés',
        instruction: myTask
          ? 'Faites avancer chaque marché à l’étape indiquée. Les étapes du ST (signature) et du SB (engagement budgétaire) apparaissent sur chaque marché.'
          : 'Aucune étape ne vous attend pour le moment : chaque marché indique qui doit agir.',
        outcomes: [
          {
            when: 'Une fois l’ordre de service notifié',
            then: 'le marché est contractualisé : c’est la dernière étape suivie dans SIGAO.',
          },
        ],
      };
    if (isExecutionPhase)
      return { title: 'Suivi de l’exécution', instruction: 'Actions relatives à l’exécution du marché.' };
    if (isLiquidationStage) return { title: 'Liquidation', instruction: 'Dossier de paiement du marché.' };
    return null;
  })();

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <DaoTabsList tabs={tabs} project={project} user={user} documentsTodo={documentsTodo} />
      <DaoTabPanel value="actions">
        {!smActions || !panelCopy ? (
          <NoActionPanel project={project} user={user} onOpenTab={setActiveTab} />
        ) : isExamenSmStage ? (
          // The documents to consult sit beside the decision they gate; the decision sticks to the bottom of the
          // screen (F02), so it never needs a scroll
          <ActionPanel
            kind={ceRemarks ? 'correction' : 'action'}
            title={panelCopy.title}
            instruction={panelCopy.instruction}
            outcomes={panelCopy.outcomes}
            onOpenDocuments={() => setActiveTab('documents')}
            blockedReason={validationBlockedReason ?? forwardReviewReason}
            blockedId="sm-validation-blocked"
            stickyActions
            actions={smActions}
            aside={
              <ConsultationChecklist
                projectId={project.id || ''}
                stage={PROJECT_STAGES.EXAMEN_SM}
                documents={documents || []}
                loadFailed={documentsLoadFailed}
                decisions={['transmettre le DAO au CE', 'le retourner au ST']}
                reviews={reviews}
                userId={user.id}
                onOpenDocuments={() => setActiveTab('documents')}
              />
            }
          >
            {ceRemarks && (
              <ReturnedRemarks from={`du ${CE_FULL_NAME}`} date={ceRemarks.date} comment={ceRemarks.comment}>
                Intégrez les corrections (ou retournez le DAO au Service Technique) avant de le transmettre à nouveau.
              </ReturnedRemarks>
            )}
            {stResponse && (
              <RemarkResponseNote from="du Service Technique" date={stResponse.date} text={stResponse.text} />
            )}
            <DecisionSummary project={project} title="Ce que vous examinez" />
          </ActionPanel>
        ) : (
          <ActionPanel
            kind={myTask ? 'action' : 'follow'}
            title={panelCopy.title}
            instruction={panelCopy.instruction}
            outcomes={panelCopy.outcomes}
            onOpenDocuments={canEditDocuments ? () => setActiveTab('documents') : undefined}
          >
            {smActions}
          </ActionPanel>
        )}
      </DaoTabPanel>
      <DaoTabPanel value="documents">
        <DaoDocumentsTab
          project={project}
          user={user}
          canEdit={
            isExamenSmStage ||
            isReadyToPublish ||
            isBiddingStage ||
            isAwardStage ||
            isContractingStage ||
            isLiquidationStage
          }
          onDocumentsChange={setDocuments}
        />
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
