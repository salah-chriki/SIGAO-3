'use client';

import { toApiDate } from '@/lib/formatDateTime';
import { usePasswordStatus } from '@/hooks/use-password-status';
import { useState, useMemo, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Tabs } from '@/components/ui/tabs';
import { DaoTabPanel, DaoTabsList, useDaoTab, type DaoTab } from './dao-tabs';
import { currentOwners } from './dao-status-strip';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Project, User, ProjectStage, UserRole, Document } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { Button } from '@/components/ui/button';
import { UserCheck, AlertTriangle, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ProvisionalTimeline } from './provisional-timeline';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useAuthStore } from '@/stores/auth-store';
import { useDocumentStore } from '@/stores/document-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingRegion } from '@/components/ui/loading-skeletons';
import { PROJECT_STAGES, HISTORY_ACTIONS, CE_FULL_NAME, isClosedUnsuccessful } from '@/lib/organization';
import { HistoryLog } from '@/components/shared/history-log';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { DaoDetails } from './dao-details';
import { hasUserPermission } from '@/lib/user-permissions';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';
import { useDocumentValidation } from '@/hooks/useDocumentValidation';
import { checkPhaseGating, gateBlockedReason, getPhaseGatingWarningMessage } from '@/lib/phase-gating';
import { DocumentChecklist } from '@/components/shared/document-checklist';
import { ConsultationChecklist } from './consultation-checklist';
import { DecisionSummary } from './decision-summary';
import { getRoleFullName } from '@/lib/role-labels';
import { mapCategoryToFrontend } from '@/lib/document-category-mapping';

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
  const { projectMasters } = useProjectMasterStore();
  const { allUsers } = useAuthStore();
  const { addNotification } = useNotificationStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const fetchDocuments = useDocumentStore(state => state.fetchDocuments);
  const storedDocuments = useDocumentStore(state => state.getDocuments(project.id || ''));

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const projectDirectionName = directionAbbrMap.get(project.directionId) || project.directionId;
  const projectDivisionName = divisionAbbrMap.get(project.divisionId) || project.divisionId;

  const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);

  const [comments, setComments] = useState('');
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  const [selectedBidId, setSelectedBidId] = useState<string | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
  const tabs: DaoTab[] = canViewHistory ? ['actions', 'dao', 'timeline', 'history'] : ['actions', 'dao', 'timeline'];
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
        console.warn('Failed to prefetch DAO documents for gating:', error);
        if (!cancelled) setDocumentsLoadFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [project.id, project.dao.documents, storedDocuments, fetchDocuments]);

  // The validation gate, shown before the click: "Transmettre" and "Retourner" wait until it passes
  const validationBlockedReason =
    project.stage === PROJECT_STAGES.VALIDATION_SM
      ? gateBlockedReason(
          checkPhaseGating(documents || [], PROJECT_STAGES.VALIDATION_SM, getConsultedIds()),
          documentsLoadFailed
        )
      : null;

  // Get awarded bids from lots (new architecture)
  const awardedBids = useMemo(() => {
    return project.dao.lots
      .filter(lot => lot.awardedBidId)
      .map(lot => lot.bids?.find(b => b.id === lot.awardedBidId))
      .filter(Boolean);
  }, [project.dao.lots]);
  const awardedBid = awardedBids[0]; // For backwards compatibility

  const isValidationSmStage = project.stage === PROJECT_STAGES.VALIDATION_SM;
  const isReadyToPublish = project.stage === PROJECT_STAGES.READY_FOR_PUBLICATION;
  const isBiddingStage = project.stage === PROJECT_STAGES.TENDERING;
  const isAwardStage = project.stage === PROJECT_STAGES.AWARDING;
  const isContractingStage = project.stage === PROJECT_STAGES.CONTRACTING;
  const isExecutionPhase = project.stage
    ? ([PROJECT_STAGES.EXECUTION, PROJECT_STAGES.RECEPTION] as ProjectStage[]).includes(project.stage)
    : false;
  const isLiquidationStage = project.stage === PROJECT_STAGES.LIQUIDATION;
  const currentStage = project.stage || PROJECT_STAGES.ELABORATION;
  const revisions = project.dao.revisions?.filter(r => r.from === 'CE') || [];
  // Get the latest CE revision for displaying the alert (sorted by date)
  const latestCeRevision =
    revisions.length > 0
      ? [...revisions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
      : null;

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

  const handleSendToCE = async (actionDate: Date, reference?: string) => {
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
      const gatingCheck = checkPhaseGating(
        documents || [],
        PROJECT_STAGES.VALIDATION_SM,
        getConsultedIds(),
        validationMap
      );
      if (!gatingCheck.canAdvance) {
        toast({
          title: 'Avertissement',
          description: getPhaseGatingWarningMessage(gatingCheck, PROJECT_STAGES.VALIDATION_SM),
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
            stage: PROJECT_STAGES.VALIDATION_CE,
          },
        ],
      };
      await updateProject(updatedProject);

      if (project.id) {
        await addNotification({
          userRole: 'CE',
          actorId: user.id,
          projectId: project.id,
          message: `L’appel d’offres "${project.name}" vous a été soumis pour évaluation.`,
        });
      }

      showSuccess('Transmis!', `L’appel d’offres a été envoyé au ${CE_FULL_NAME} pour évaluation.`);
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
      const gatingCheck = checkPhaseGating(
        documents || [],
        PROJECT_STAGES.VALIDATION_SM,
        getConsultedIds(),
        validationMap
      );
      if (!gatingCheck.canAdvance) {
        toast({
          title: 'Avertissement',
          description: getPhaseGatingWarningMessage(gatingCheck, PROJECT_STAGES.VALIDATION_SM),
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

      if (project.id) {
        await addNotification({
          userRole: 'ST',
          actorId: user.id,
          projectId: project.id,
          message: `Votre DAO "${project.name}" a été retourné pour corrections.`,
        });
      }

      showSuccess('Retourné', 'DAO a été retourné au ST pour corrections.');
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
      toast({ title: 'Signé!', description: 'L’appel d’offres a été signé par le Service Marché.' });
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

      toast({ title: 'Appel d’offres publié', description: 'Le projet est maintenant visible publiquement.' });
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
            stage: project.stage,
          },
        ],
      };
      await updateProject(updatedProject);
      toast({ title: 'Transmis!', description: 'L’appel d’offres a été transmis à la commission.' });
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
      toast({ title: 'Étape suivante', description: 'Le projet est maintenant en phase d’attribution.' });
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
      toast({ title: 'Signature titulaire', description: `Le titulaire a signé le marché ${generatedReference}.` });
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
      toast({ title: 'Marché approuvé', description: `${targetMarket.reference} est prêt pour la suite.` });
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
      toast({ title: 'Marché visé', description: `${targetMarket.reference} est prêt pour la notification.` });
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
        description: `Le prestataire de ${targetMarket.reference} a été notifié.`,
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
        description: `La remise de ${targetMarket.reference} au prestataire a été enregistrée.`,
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
        description: `Le dépôt de la caution pour ${targetMarket.reference} a été enregistré.`,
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
        title: 'Exécution démarrée !',
        description: `${targetMarket.reference} est officiellement en phase d’exécution.`,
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
    if (isValidationSmStage) {
      return (
        <ValidationActions
          project={project}
          handleSendToCE={handleSendToCE}
          handleReturnToST={handleReturnToST}
          blockedReason={validationBlockedReason}
        />
      );
    }
    if (isReadyToPublish) {
      return (
        <PublicationActions
          project={project}
          documents={documents}
          onGoToDocuments={() => setActiveTab('dao')}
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

    // Fallback: Show who has the current action
    let responsibleRole: UserRole | undefined;
    let actionDescription = 'Le projet est en attente d’une action.';
    const plannedDate: Date | null = null;

    switch (project.stage) {
      case 'ELABORATION':
        responsibleRole = 'ST';
        actionDescription = `Le projet est en cours d’élaboration ou de révision par le Service Technique.`;
        break;
      case 'VALIDATION_CE':
        responsibleRole = 'CE';
        actionDescription = `Le projet est en attente d’évaluation par le ${CE_FULL_NAME}.`;
        break;
      case 'EXECUTION':
        if (project.execution?.status === 'En cours' || project.execution?.status === 'Suspendu') {
          responsibleRole = 'ST';
          actionDescription = `Le projet est en cours d’exécution par le prestataire. Le ST doit demander la réception une fois le travail terminé.`;
        }
        break;
      case 'RECEPTION':
        responsibleRole = 'ST';
        actionDescription = `Le projet est en attente des actions de réception par le Service Technique.`;
        break;
      case 'CLOSED':
        actionDescription = isClosedUnsuccessful(project.history)
          ? 'Appel d’offres déclaré infructueux : le dossier est clôturé sans attribution.'
          : 'Ce projet est terminé et archivé.';
        break;
      default:
        actionDescription = 'Aucune action n’est requise de votre part pour le moment.';
    }

    // Calculate canEdit for current action context
    const canEditDocuments =
      isValidationSmStage ||
      isReadyToPublish ||
      isBiddingStage ||
      isAwardStage ||
      isContractingStage ||
      isLiquidationStage;

    return (
      <div className="space-y-4">
        {canEditDocuments && (
          <Card className="border-info-border bg-info-subtle">
            <CardContent className="pt-6">
              <div className="flex items-start gap-4">
                <div className="p-2 bg-info-subtle rounded-full">
                  <FileText className="h-5 w-5 text-info" />
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-info-text">Gestion des documents</h4>
                  <p className="text-sm text-info-text mt-1">
                    Vous pouvez modifier les documents de l’appel d’offres avant de procéder à l’action requise.
                  </p>
                </div>
                <Button
                  variant="outline"
                  className="border-info-border text-info-text hover:bg-info-subtle hover:text-info-text"
                  onClick={() => setActiveTab('dao')}
                >
                  Gérer les documents
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Alert>
          <UserCheck className="h-4 w-4" />
          <AlertTitle>Action en attente</AlertTitle>
          <AlertDescription>
            {actionDescription}
            {responsibleRole && (
              <p className="mt-2">
                Responsable : <span className="font-semibold">{getRoleFullName(responsibleRole)}</span>
              </p>
            )}
            {plannedDate && (
              <p className="text-xs mt-1">
                Date prévisionnelle:{' '}
                <span className="font-semibold">{format(plannedDate, 'd MMMM yyyy', { locale: fr })}</span>
              </p>
            )}
          </AlertDescription>
        </Alert>
      </div>
    );
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <DaoTabsList tabs={tabs} project={project} user={user} />
      <DaoTabPanel value="actions">
        {/* At validation the documents to consult sit beside the action they gate */}
        <div
          className={
            isValidationSmStage ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(32rem,42rem)]' : undefined
          }
        >
          {/* At validation the decision bar sticks to the bottom of the screen (F02), so it never needs a scroll */}
          <div className={isValidationSmStage ? 'flex min-w-0 flex-col gap-4 lg:self-stretch' : undefined}>
            <Card>
              <CardHeader>
                <CardTitle>{myTask ? `À vous : ${myTask.action}` : 'Suivi du dossier'}</CardTitle>
                <CardDescription>
                  {isValidationSmStage
                    ? 'Vérifiez ce que vous validez et consultez les pièces requises, puis décidez.'
                    : myTask
                      ? 'Ce qui reste à faire à cette étape, et les actions disponibles.'
                      : 'Rien n’est attendu de vous pour le moment : voici où en est le dossier.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* CE Revision Alert */}
                {latestCeRevision !== null && latestCeRevision.treated === false && (
                  <Alert variant="destructive" className="border-destructive-border bg-destructive-subtle">
                    <div className="flex items-start">
                      <AlertTriangle className="h-5 w-5 text-destructive mt-1 flex-shrink-0" />
                      <div className="ml-3">
                        <AlertTitle className="text-destructive font-semibold">
                          Validation CE : Corrections demandées
                        </AlertTitle>
                        <AlertDescription className="text-destructive mt-2">
                          <p className="font-medium">Remarques du {CE_FULL_NAME} :</p>
                          <p className="mt-1 italic bg-card text-card-foreground p-3 rounded border">
                            "{latestCeRevision.comment}"
                          </p>
                          <p className="mt-2 text-sm">
                            L’appel d’offres n’a pas été validé par le CE. Veuillez apporter les corrections demandées
                            avant de soumettre à nouveau pour validation.
                          </p>
                        </AlertDescription>
                      </div>
                    </div>
                  </Alert>
                )}
                {isValidationSmStage && <DecisionSummary project={project} />}
                {!isValidationSmStage && renderActions()}
              </CardContent>
              {/* The decision sits in the task's own card, and sticks to the bottom of the screen (F02) so it never needs a scroll */}
              {isValidationSmStage && (
                <div className="sticky bottom-0 z-10 rounded-b-lg border-t bg-card p-4">
                  {renderActions()}
                </div>
              )}
            </Card>
          </div>
          {isValidationSmStage && (
            <ConsultationChecklist
              projectId={project.id || ''}
              stage={PROJECT_STAGES.VALIDATION_SM}
              documents={documents || []}
              loadFailed={documentsLoadFailed}
            />
          )}
        </div>
      </DaoTabPanel>
      <DaoTabPanel value="dao">
        <DaoDetails
          project={project}
          user={user}
          canEditDocuments={
            isValidationSmStage ||
            isReadyToPublish ||
            isBiddingStage ||
            isAwardStage ||
            isContractingStage ||
            isLiquidationStage
          }
          onDocumentsChange={setDocuments}
        />
        {/* Document Checklist for current phase */}
        <DocumentChecklist
          documents={documents}
          currentStage={currentStage}
          projectId={project.id || ''}
          className="mt-6"
        />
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
