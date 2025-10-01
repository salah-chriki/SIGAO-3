
'use client';

import { useEffect } from 'react';
import { usePasswordStatus } from '@/hooks/use-password-status';
import { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { GenerateContractForm } from './generate-contract-form';
import type { Project, User, Bid, ProjectStage, UserRole } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { Button } from '@/components/ui/button';
import { Trophy, Download, UserCheck, Hash } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, addDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ProvisionalTimeline } from './provisional-timeline';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useAuthStore } from '@/stores/auth-store';
import { Badge } from '@/components/ui/badge';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { cn, completePreviousStage } from '@/lib/utils';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Skeleton } from '@/components/ui/skeleton';
import { STAGE_DISPLAY_NAMES, stageVariantMap, PROJECT_STAGES, HISTORY_ACTIONS } from '@/lib/organization';
import { HistoryLog } from '@/components/shared/history-log';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';

// Dynamic imports for action components
const ValidationActions = dynamic(() => import('./sm-dao-actions/validation-actions').then(m => m.ValidationActions), { loading: () => <Skeleton className="h-24" /> });
const PublicationActions = dynamic(() => import('./sm-dao-actions/publication-actions').then(m => m.PublicationActions), { loading: () => <Skeleton className="h-32" /> });
const BiddingActions = dynamic(() => import('./sm-dao-actions/bidding-actions').then(m => m.BiddingActions), { loading: () => <Skeleton className="h-24" /> });
const AwardActions = dynamic(() => import('./sm-dao-actions/award-actions').then(m => m.AwardActions), { loading: () => <Skeleton className="h-24" /> });
const ContractingActions = dynamic(() => import('./sm-dao-actions/contracting-actions').then(m => m.ContractingActions), { loading: () => <Skeleton className="h-48" /> });
const ExecutionActions = dynamic(() => import('./sm-dao-actions/execution-actions').then(m => m.ExecutionActions), { loading: () => <Skeleton className="h-24" /> });
const LiquidationActions = dynamic(() => import('./sm-dao-actions/liquidation-actions').then(m => m.LiquidationActions), { loading: () => <Skeleton className="h-24" /> });


interface SmDaoViewProps {
  project: Project;
  user: User;
}

export default function SmDaoView({ project, user }: SmDaoViewProps) {
  // Check password status
  usePasswordStatus();

  const updateProject = useProjectStore((state) => state.updateProject);
  const { projectMasters } = useProjectMasterStore();
  const { allUsers } = useAuthStore();
  const { addNotification } = useNotificationStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const { projects: allProjects } = useProjectStore();

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const projectDirectionName = directionAbbrMap.get(project.directionId) || project.directionId;
  const projectDivisionName = divisionAbbrMap.get(project.divisionId) || project.divisionId;

  const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);

  const [comments, setComments] = useState('');
  const { toast } = useToast();
  const [selectedBidId, setSelectedBidId] = useState<string | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);

  const awardedBid = project.bids?.find(b => b.id === project.awardedBidId);

  const isValidationSmStage = project.stage === PROJECT_STAGES.VALIDATION_SM;
  const isReadyToPublish = project.stage === PROJECT_STAGES.READY_FOR_PUBLICATION;
  const isBiddingStage = project.stage === PROJECT_STAGES.TENDERING;
  const isAwardStage = project.stage === PROJECT_STAGES.AWARDING;
  const isContractingStage = project.stage === PROJECT_STAGES.CONTRACTING;
  const isExecutionPhase = ([PROJECT_STAGES.EXECUTION, PROJECT_STAGES.RECEPTION] as ProjectStage[]).includes(project.stage);
  const isLiquidationStage = project.stage === PROJECT_STAGES.LIQUIDATION;

  const runAction = async (action: () => Promise<any>) => {
    setIsActionLoading(true);
    try {
      await action();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: error instanceof Error ? error.message : "Une erreur inconnue est survenue.",
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleSendToCE = async (actionDate: Date, reference?: string) => {
    await runAction(async () => {
      // Use provided reference or generate one if not already assigned
      let updatedDao = { ...project.dao };
      if (!updatedDao.reference) {
        const referenceToUse = reference || generateReference();
        updatedDao = {
          ...updatedDao,
          reference: referenceToUse
        };
      }
      
      const updatedProject: Project = {
        ...project,
        dao: updatedDao,
        stage: PROJECT_STAGES.VALIDATION_CE,
        history: [
          { 
            id: `hist-${Date.now()}`, 
            timestamp: new Date(), 
            actionDate: actionDate, 
            userId: user.id, 
            userName: user.fullName,
            role: user.role,
            action: `${HISTORY_ACTIONS.DAO_SENT_TO_CE}${updatedDao.reference ? ` Référence: ${updatedDao.reference}` : ''}`, 
            stage: PROJECT_STAGES.VALIDATION_CE 
          }
        ]
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'CE',
        actorId: user.id,
        projectId: project.id,
        message: `Le DAO "${project.name}" vous a été soumis pour évaluation.`,
      });

      toast({ title: 'Transmis!', description: "Le DAO a été envoyé à la Commission d'Évaluation." });
    });
  };

  const handleReturnToST = async (actionDate: Date, comments: string, reference?: string) => {
    await runAction(async () => {
      if (!comments) {
        throw new Error('Les commentaires sont obligatoires.');
      }
      
      // Use provided reference or generate one if not already assigned
      let updatedDao = { ...project.dao };
      if (!updatedDao.reference) {
        const referenceToUse = reference || generateReference();
        updatedDao = {
          ...updatedDao,
          reference: referenceToUse
        };
      }
      
      const updatedProject: Project = {
        ...project,
        dao: updatedDao,
        stage: PROJECT_STAGES.ELABORATION,
        history: [
          { 
            id: `hist-${Date.now()}`, 
            timestamp: new Date(), 
            actionDate: actionDate, 
            userId: user.id, 
            userName: user.fullName,
            role: user.role,
            action: `${HISTORY_ACTIONS.DAO_RETURNED_TO_ST}${updatedDao.reference ? ` Référence: ${updatedDao.reference}` : ''}`, 
            details: comments, 
            stage: PROJECT_STAGES.ELABORATION 
          }
        ]
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'ST',
        actorId: user.id,
        projectId: project.id,
        message: `Votre DAO "${project.name}" a été retourné pour corrections.`,
      });

      toast({ title: 'Retourné', description: 'Le projet a été retourné au ST pour corrections.' });
    });
  };

  const generateReference = (): string => {
    const directionAbbr = directionAbbrMap.get(project.directionId) || 'DIR';
    const year = new Date().getFullYear();
    
    const projectsWithRefForYearAndDirection = allProjects.filter(
      p => p.dao.reference?.startsWith(`DAO-`) && p.dao.reference.includes(`-${directionAbbr}-${year}`)
    );
    
    const orderNumber = projectsWithRefForYearAndDirection.length + 1;
    const paddedOrderNumber = String(orderNumber).padStart(3, '0');
    return `DAO-${paddedOrderNumber}-${directionAbbr}-${year}`;
  };

  const handleTransmitToCommission = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        dao: { ...project.dao, commissionTransmission: true, reference: project.dao.reference },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.DAO_TRANSMITTED_COMMISSION,
          stage: project.stage
        }]
      };
      await updateProject(updatedProject);
      toast({ title: 'Transmis!', description: "Le DAO a été transmis à la commission d'appel d'offres." });
    });
  };

  const handleSignDao = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        dao: { ...project.dao, daoSigned: true },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.DAO_SIGNED_SM,
          stage: project.stage
        }]
      };
      await updateProject(updatedProject);
      toast({ title: 'Signé!', description: "Le DAO a été signé par le Service Marché." });
    });
  };

  const handlePublishTender = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        dao: { ...project.dao, isPublished: true },
        stage: PROJECT_STAGES.TENDERING,
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.TENDER_PUBLISHED,
          stage: PROJECT_STAGES.TENDERING
        }]
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'ST',
        actorId: user.id,
        projectId: project.id,
        message: `Votre DAO "${project.name}" a été publié et est maintenant en phase d'appel d'offres.`,
      });

      toast({ title: 'Appel d\'Offres Publié!', description: "Le projet est maintenant visible publiquement." });
    });
  };

  const handleEndBidding = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        stage: PROJECT_STAGES.AWARDING,
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS,
          stage: PROJECT_STAGES.AWARDING
        }]
      };
      await updateProject(updatedProject);
      toast({ title: 'Étape suivante', description: "Le projet est maintenant en phase d'attribution." });
    });
  };

  const handleDeclareUnsuccessful = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        stage: PROJECT_STAGES.ELABORATION,
        awardedBidId: undefined, // Clear any potential award
        bids: project.bids, // Keep bids for historical record if needed
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.TENDER_UNSUCCESSFUL,
          stage: PROJECT_STAGES.ELABORATION
        }]
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'ST',
        actorId: user.id,
        projectId: project.id,
        message: `L'appel d'offres pour "${project.name}" a été déclaré infructueux.`,
      });

      toast({ variant: 'destructive', title: 'Déclaré Infructueux', description: "Le projet a été retourné à l'étape d'élaboration." });
    });
  };

  const handleConfirmAward = async (actionDate: Date) => {
    await runAction(async () => {
      if (!selectedBidId) {
        throw new Error('Veuillez sélectionner un prestataire.');
      }
      const awardedBid = project.bids?.find(b => b.id === selectedBidId);
      if (!awardedBid) {
        throw new Error('Prestataire sélectionné non trouvé.');
      }


      const updatedProject: Project = {
        ...project,
        stage: PROJECT_STAGES.CONTRACTING,
        awardedBidId: awardedBid.id,
        contract: {
          content: ''
        },
        history: [
          {
            id: `hist-judg-${Date.now()}`,
            timestamp: new Date(),
            actionDate: actionDate,
            userId: user.id,
            userName: user.fullName,
            role: user.role,
            action: HISTORY_ACTIONS.DEFINITIVE_JUDGEMENT,
            stage: PROJECT_STAGES.AWARDING
          },
          {
            id: `hist-info-${Date.now() + 1}`,
            timestamp: new Date(),
            actionDate: actionDate,
            userId: user.id,
            userName: user.fullName,
            role: user.role,
            action: `${HISTORY_ACTIONS.AWARD_NOTIFICATION} : ${awardedBid.companyName}`,
            stage: PROJECT_STAGES.CONTRACTING
          },
          {
            id: `hist-estab-${Date.now() + 2}`,
            timestamp: new Date(),
            actionDate: actionDate,
            userId: user.id,
            userName: user.fullName,
            role: user.role,
            action: HISTORY_ACTIONS.MARKET_ESTABLISHMENT,
            stage: PROJECT_STAGES.CONTRACTING
          }
        ]
      };
      await updateProject(updatedProject);

      toast({ title: 'Attribué!', description: `Le marché a été attribué à ${awardedBid.companyName}.` });
      setSelectedBidId(null); // Reset state
    });
  };

  const handleApproveMarket = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        contract: { ...(project.contract!), marketApproved: true },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.MARKET_APPROVED_SM,
          stage: PROJECT_STAGES.CONTRACTING
        }]
      };
      await updateProject(updatedProject);
      toast({ title: "Marché Approuvé", description: "Le marché est prêt pour la suite." });
    });
  };

  const handleVisaMarket = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        contract: { ...(project.contract!), marketVisa: true },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.MARKET_VISA_SM,
          stage: PROJECT_STAGES.CONTRACTING
        }]
      };
      await updateProject(updatedProject);
      toast({ title: "Marché Visé", description: "Le marché est prêt pour la notification." });
    });
  };

  const handleNotifyApproval = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        contract: { ...(project.contract!), approvalNotified: true },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER,
          stage: PROJECT_STAGES.CONTRACTING
        }]
      };
      await updateProject(updatedProject);
      toast({ title: "Approbation Notifiée", description: "Le prestataire a été notifié." });
    });
  };

  const handleConfirmMarketHandover = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        contract: { ...(project.contract!), prestataireSigned: true },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED,
          stage: PROJECT_STAGES.CONTRACTING
        }]
      };
      await updateProject(updatedProject);
      toast({ title: "Remise confirmée", description: "La remise du marché au prestataire a été enregistrée." });
    });
  };

  const handleConfirmFinalGuarantee = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        contract: { ...(project.contract!), finalGuaranteeUrl: '#' },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.FINAL_GUARANTEE_CONFIRMED,
          stage: PROJECT_STAGES.CONTRACTING
        }]
      };
      await updateProject(updatedProject);
      toast({ title: "Caution confirmée", description: "Le dépôt de la caution définitive a été enregistré." });
    });
  };

  const handleStartExecution = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedHistory = completePreviousStage(project.history, actionDate);
      const updatedProject: Project = {
        ...project,
        stage: PROJECT_STAGES.EXECUTION,
        contract: {
          ...(project.contract!),
          serviceOrderUrl: '#'
        },
        execution: {
          status: 'En cours',
        },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.SERVICE_ORDER_ISSUED,
          stage: PROJECT_STAGES.EXECUTION
        }]
      };
      await updateProject(updatedProject);

      toast({ title: 'Exécution Démarrée!', description: "Le projet est officiellement en phase d'exécution." });
    });
  };

  const handleStopOrder = async (reason: string, actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        execution: { ...project.execution!, status: 'Suspendu', stopOrder: { ...project.execution!.stopOrder!, date: actionDate, reason } },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.EXECUTION_STOP_ORDER,
          details: reason,
          stage: project.stage
        }]
      };
      await updateProject(updatedProject);
      toast({ variant: 'destructive', title: "Exécution Suspendue", description: "Un ordre d'arrêt a été transmis au prestataire." });
    });
  }

  const handleResumeOrder = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        execution: { ...project.execution!, status: 'En cours', resumeOrder: { date: new Date() } },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.EXECUTION_RESUME_ORDER,
          stage: project.stage
        }]
      };
      await updateProject(updatedProject);
      toast({ title: "Exécution Reprise", description: "Un ordre de reprise a été transmis au prestataire." });
    });
  }

  const handleMiseEnDemeure = async (reason: string, actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        execution: { ...project.execution!, status: 'En mise en demeure', miseEnDemeure: { date: new Date(), reason } },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.MISE_EN_DEMEURE,
          details: reason,
          stage: project.stage
        }]
      };
      await updateProject(updatedProject);
      toast({ variant: 'destructive', title: "Mise en Demeure Envoyée", description: "Le prestataire a été formellement mis en demeure." });
    });
  }

  const handleInitiatePayment = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        stage: PROJECT_STAGES.LIQUIDATION,
        payment: { status: 'En examen SOR', paymentFileUrl: '#' },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.PAYMENT_FILE_SENT_TO_SOR,
          stage: PROJECT_STAGES.LIQUIDATION
        }]
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'SOR',
        actorId: user.id,
        projectId: project.id,
        message: `Le dossier de paiement pour "${project.name}" vous a été soumis pour examen.`,
      });

      toast({ title: "Dossier Transmis", description: "Le dossier de paiement a été envoyé au Service Ordonnateur." });
    });
  }

  const handleResubmitToSor = async (actionDate: Date) => {
    await runAction(async () => {
      const updatedProject: Project = {
        ...project,
        payment: { ...project.payment!, status: 'En examen SOR', correctionsSubmitted: false, sorRemarks: '', tpRemarks: '' },
        history: [{
          id: `hist-${Date.now()}`,
          timestamp: new Date(),
          actionDate: actionDate,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: HISTORY_ACTIONS.PAYMENT_FILE_RESUBMITTED_TO_SOR,
          stage: project.stage
        }]
      };
      await updateProject(updatedProject);

      await addNotification({
        userRole: 'SOR',
        actorId: user.id,
        projectId: project.id,
        message: `Le dossier de paiement corrigé pour "${project.name}" vous a été resoumis.`,
      });      

      toast({ title: "Dossier Resoumis", description: "Le dossier de paiement a été renvoyé au Service Ordonnateur." });
    });
  }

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
  //           id: `hist-${Date.now()}`, 
  //           timestamp: new Date(), 
  //           actionDate: actionDate, 
  //           userId: user.id, 
  //           action: `${HISTORY_ACTIONS.DAO_VALIDATED_CE} Référence assignée: ${referenceToUse}`, 
  //           stage: project.stage 
  //         },
  //       ]
  //     };
      
  //     await updateProject(updatedProject);
  //     toast({ title: 'Référence Assignée!', description: `La référence ${referenceToUse} a été assignée au DAO.` });
  //   });
  // };

  const renderActions = () => {
    if (isValidationSmStage) {
      return <ValidationActions project={project} handleSendToCE={handleSendToCE} handleReturnToST={handleReturnToST} />;
    }
    if (isReadyToPublish) {
      return <PublicationActions project={project} handleTransmitToCommission={handleTransmitToCommission} handleSignDao={handleSignDao} handlePublishTender={handlePublishTender} />;
    }
    if (isBiddingStage) {
      return <BiddingActions project={project} user={user} handleEndBidding={handleEndBidding} />;
    }
    if (isAwardStage) {
      return <AwardActions project={project} selectedBidId={selectedBidId} setSelectedBidId={setSelectedBidId} handleDeclareUnsuccessful={handleDeclareUnsuccessful} handleConfirmAward={handleConfirmAward} />;
    }
    if (isContractingStage) {
      return <ContractingActions project={project} handleApproveMarket={handleApproveMarket} handleVisaMarket={handleVisaMarket} handleNotifyApproval={handleNotifyApproval} handleConfirmMarketHandover={handleConfirmMarketHandover} handleConfirmFinalGuarantee={handleConfirmFinalGuarantee} handleStartExecution={handleStartExecution} isLoading={isActionLoading} />;
    }
    if (isExecutionPhase) {
      return <ExecutionActions project={project} comments={comments} setComments={setComments} handleStopOrder={handleStopOrder} handleResumeOrder={handleResumeOrder} handleMiseEnDemeure={handleMiseEnDemeure} />;
    }
    if (isLiquidationStage) {
      return <LiquidationActions project={project} handleInitiatePayment={handleInitiatePayment} handleResubmitToSor={handleResubmitToSor} />;
    }

    // Fallback: Show who has the current action
    let responsibleUser: User | undefined;
    let actionDescription = "Le projet est en attente d'une action.";
    let plannedDate: Date | null = null;
    let roleToFind: UserRole | undefined;

    switch (project.stage) {
      case 'ELABORATION':
        roleToFind = 'ST';
        actionDescription = `Le projet est en cours d'élaboration ou de révision par le Service Technique.`;
        break;
      case 'VALIDATION_CE':
        roleToFind = 'CE';
        actionDescription = `Le projet est en attente d'évaluation par la Commission d'Évaluation.`;
        break;
      case 'EXECUTION':
        if(project.execution?.status === 'En cours' || project.execution?.status === 'Suspendu'){
          roleToFind = 'ST';
          actionDescription = `Le projet est en cours d'exécution par le prestataire. Le ST doit demander la réception une fois le travail terminé.`;
        }
        break;
      case 'RECEPTION':
        roleToFind = 'ST';
        actionDescription = `Le projet est en attente des actions de réception par le Service Technique.`;
        break;
      case 'CLOSED':
        actionDescription = "Ce projet est terminé et archivé.";
        break;
      default:
        actionDescription = "Aucune action n'est requise de votre part pour le moment.";
    }

    if (roleToFind) {
      responsibleUser = allUsers.find(u =>
        u.role === roleToFind &&
        (roleToFind === 'ST' ? u.id === project.initiatorId : u.directionId === project.directionId)
      );
    }
    
    // Calculate planned date if applicable
    if (project.stage === 'VALIDATION_CE' && project.dao.expectedLaunchDate) {
      const openPlisEvent = project.history.find(h => h.action === HISTORY_ACTIONS.DAO_SENT_TO_CE);
      if(openPlisEvent?.actionDate) {
        // This logic might need refinement based on business rules for CE validation timeframe
      }
    }


    return (
      <Alert>
        <UserCheck className="h-4 w-4" />
        <AlertTitle>Action en Attente</AlertTitle>
        <AlertDescription>
            {actionDescription}
            {responsibleUser && (
                <p className="mt-2">Responsable: <span className="font-semibold">{responsibleUser.fullName} ({responsibleUser.role})</span></p>
            )}
            {plannedDate && (
                <p className="text-xs mt-1">Date prévisionnelle: <span className="font-semibold">{format(plannedDate, 'd MMMM yyyy', { locale: fr })}</span></p>
            )}
        </AlertDescription>
      </Alert>
    );
  }


  return (
    <Tabs defaultValue="actions" className="w-full">
      <TabsList className="grid w-full grid-cols-2 md:grid-cols-6">
        <TabsTrigger value="actions">Actions Contextuelles</TabsTrigger>
        <TabsTrigger value="dao">Détails du DAO</TabsTrigger>
        <TabsTrigger value="timeline">Échéancier</TabsTrigger>
        <TabsTrigger value="bidders">Soumissionnaires</TabsTrigger>
        <TabsTrigger value="contract">Contrat</TabsTrigger>
        <TabsTrigger value="history">Historique</TabsTrigger>
      </TabsList>
      <TabsContent value="actions">
        <Card>
          <CardHeader>
            <CardTitle>Actions Contextuelles</CardTitle>
            <CardDescription>Effectuez des actions en fonction de l'étape actuelle du projet: <Badge variant={stageVariantMap[project.stage] || 'secondary'}>{STAGE_DISPLAY_NAMES[project.stage]}</Badge></CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {renderActions()}
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="dao">
        <Card>
          <CardHeader>
            <CardTitle>DAO: {project.name}</CardTitle>
            <CardDescription>Récapitulatif des informations du DAO.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1">
                <p className="font-medium text-muted-foreground">Projet Associé</p>
                {projectMaster ? (
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-normal leading-tight">
                        {projectMaster.title}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-xl">
                      <DialogHeader>
                        <DialogTitle>{projectMaster.title}</DialogTitle>
                        <DialogDescription>
                          Détails du projet : {projectMaster.identifier}
                        </DialogDescription>
                      </DialogHeader>
                    </DialogContent>
                  </Dialog>
                ) : (
                  <p>N/A</p>
                )}
              </div>
              <div className="space-y-1">
                <p className="font-medium text-muted-foreground">Direction & Division</p>
                <p>{projectDirectionName} &gt; {projectDivisionName}</p>
              </div>
              <div className="space-y-1">
                <p className="font-medium text-muted-foreground">Budget Estimé</p>
                <p className="font-semibold">{project.dao.estimatedBudget.toLocaleString('fr-FR')} MAD</p>
              </div>
              {project.dao.expectedLaunchDate && (
                <div className="space-y-1">
                  <p className="font-medium text-muted-foreground">Date de lancement prévue</p>
                  <p className="font-semibold">{format(new Date(project.dao.expectedLaunchDate), 'd MMMM yyyy', { locale: fr })}</p>
                </div>
              )}
              <div className="space-y-1">
                <p className="font-medium text-muted-foreground">Attributaire</p>
                {awardedBid ? (
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-normal leading-tight">
                        <Trophy className="w-4 h-4 text-yellow-500 mr-2" />
                        <span className="font-semibold">{awardedBid.companyName || 'N/A'}</span>
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Détails de l'Attributaire</DialogTitle>
                        <DialogDescription>{awardedBid.companyName || 'N/A'}</DialogDescription>
                      </DialogHeader>
                      <div className="grid gap-4 py-4 text-sm">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Identifiant Fiscal</p>
                            <p>{awardedBid.taxId || 'N/A'}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Date de Soumission</p>
                            <p>{format(new Date(awardedBid.submissionDate), 'd MMMM yyyy', { locale: fr })}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Montant de l'Offre</p>
                            <p className="font-semibold">{typeof awardedBid.amount === 'number' ? `${awardedBid.amount.toLocaleString('fr-FR')} MAD` : 'N/A'}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Délai d'Exécution</p>
                            <p>{awardedBid.executionTimeframe || 'N/A'}</p>
                          </div>
                        </div>
                        {awardedBid.observations && (
                          <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Observations</p>
                            <p className="text-muted-foreground">{awardedBid.observations || 'N/A'}</p>
                          </div>
                        )}
                      </div>
                    </DialogContent>
                  </Dialog>
                ) : (
                  <p>N/A</p>
                )}
              </div>
            </div>
            <div>
              <h4 className="text-sm font-medium text-muted-foreground">Description</h4>
              <p className="text-sm">{project.dao.description}</p>
            </div>
            {(() => {
              const canEdit = isValidationSmStage || isReadyToPublish || isBiddingStage || isAwardStage || isContractingStage || isLiquidationStage;
              return <EditableDaoDocuments project={project} user={user} canEdit={canEdit} />;
            })()}
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="timeline">
        <ProvisionalTimeline project={project} />
      </TabsContent>
      <TabsContent value="bidders">
        <Card>
          <CardHeader>
            <CardTitle>Soumissionnaires</CardTitle>
            <CardDescription>Liste des prestataires ayant soumis une offre pour ce projet.</CardDescription>
          </CardHeader>
          <CardContent>
            {project.bids && project.bids.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Prestataire</TableHead>
                    <TableHead>Identifiant Fiscal</TableHead>
                    <TableHead>Date de Soumission</TableHead>
                    <TableHead>Montant de l'Offre</TableHead>
                    <TableHead>Délai d'Exécution</TableHead>
                    <TableHead>Observations</TableHead>
                    <TableHead className="text-right">Documents</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {project.bids.map(bid => (
                    <TableRow key={bid.id} className={cn(bid.id === awardedBid?.id && 'bg-success/10')}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="link" className="p-0 h-auto justify-start text-left font-normal leading-tight">
                                {bid.companyName || 'N/A'}
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>Détails du Soumissionnaire</DialogTitle>
                                <DialogDescription>{bid.companyName || 'N/A'}</DialogDescription>
                              </DialogHeader>
                              <div className="grid gap-4 py-4 text-sm">
                                <div className="grid grid-cols-2 gap-4">
                                  <div className="space-y-1">
                                    <p className="font-medium text-muted-foreground">Identifiant Fiscal</p>
                                    <p>{bid.taxId || 'N/A'}</p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="font-medium text-muted-foreground">Date de Soumission</p>
                                    <p>{format(new Date(bid.submissionDate), 'd MMMM yyyy, HH:mm', { locale: fr })}</p>
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                  <div className="space-y-1">
                                    <p className="font-medium text-muted-foreground">Montant de l'Offre</p>
                                    <p className="font-semibold">{typeof bid.amount === 'number' ? `${bid.amount.toLocaleString('fr-FR')} MAD` : 'N/A'}</p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="font-medium text-muted-foreground">Délai d'Exécution</p>
                                    <p>{bid.executionTimeframe || 'N/A'}</p>
                                  </div>
                                </div>
                                {bid.observations && (
                                  <div className="space-y-1">
                                    <p className="font-medium text-muted-foreground">Observations</p>
                                    <p className="text-muted-foreground">{bid.observations || 'N/A'}</p>
                                  </div>
                                )}
                              </div>
                            </DialogContent>
                          </Dialog>
                          {bid.id === awardedBid?.id && <Badge variant="success">Attribué</Badge>}
                        </div>
                      </TableCell>
                      <TableCell>{bid.taxId || 'N/A'}</TableCell>
                      <TableCell>{format(new Date(bid.submissionDate), 'd MMMM yyyy', { locale: fr })}</TableCell>
                      <TableCell>{typeof bid.amount === 'number' ? `${bid.amount.toLocaleString('fr-FR')} MAD` : 'N/A'}</TableCell>
                      <TableCell>{bid.executionTimeframe || 'N/A'}</TableCell>
                      <TableCell>{bid.observations || 'N/A'}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" asChild>
                          <a href={bid.documents?.[0]?.url || '#'} target="_blank" rel="noopener noreferrer">
                            <Download className="mr-2 h-4 w-4" />
                            Voir l'offre
                          </a>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8 border-2 border-dashed rounded-lg">
                <p className="text-muted-foreground">Aucune soumission reçue pour le moment.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="contract">
        <Card>
          <CardHeader>
            <CardTitle>Génération & Gestion du Contrat</CardTitle>
          </CardHeader>
          <CardContent>
            <GenerateContractForm project={project} />
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="history">
        <HistoryLog history={project.history} />
      </TabsContent>
    </Tabs>
  );
}

    