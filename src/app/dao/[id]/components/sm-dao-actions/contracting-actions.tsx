
'use client';

import { Button } from "@/components/ui/button";
import { Check, Send, CheckSquare, ShieldCheck, CheckCheck, FileSignature, AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import type { Project } from "@/lib/types";
import { useMemo } from "react";
import { ActionDialogWithDate } from "@/components/shared/action-dialog-with-date";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { formatDateTime } from "@/lib/formatDateTime";

interface ContractingActionsProps {
  project: Project;
  handleApproveMarket: (actionDate: Date) => void;
  handleVisaMarket: (actionDate: Date) => void;
  handleNotifyApproval: (actionDate: Date) => void;
  handleConfirmMarketHandover: (actionDate: Date) => void;
  handleConfirmFinalGuarantee: (actionDate: Date) => void;
  handleStartExecution: (actionDate: Date) => void;
  isLoading: boolean;
}

export function ContractingActions({
  project,
  handleApproveMarket,
  handleVisaMarket,
  handleNotifyApproval,
  handleConfirmMarketHandover,
  handleConfirmFinalGuarantee,
  handleStartExecution,
  isLoading
}: ContractingActionsProps) {
  const visaRequired = project.dao.estimatedBudget >= 1000000;
  
  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
        .map(h => new Date(h.actionDate ?? h.timestamp))
        .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  // Find the most recent CE comment from history
  const recentCeComment = useMemo(() => {
    // Look for the most recent CE validation with details
    const ceEvents = project.history
      .filter(h => h.action.includes('DAO_VALIDATED_CE') && h.details)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    
    return ceEvents.length > 0 ? ceEvents[0] : null;
  }, [project.history]);

  const contractSteps = [
    { label: "Signature Technique (ST)", completed: !!project.contract?.signedByST },
    { 
      label: "Engagement Budgétaire (SB)", 
      completed: !!project.contract?.budgetApproved,
      rejected: project.contract?.budgetApproved === false
    },
    { label: "Approbation Marché (SM)", completed: !!project.contract?.marketApproved },
    visaRequired ? { label: "Visa Marché (SM)", completed: !!project.contract?.marketVisa } : null,
    { label: "Notification au Prestataire (SM)", completed: !!project.contract?.approvalNotified },
    { label: "Remise du Marché (SM)", completed: !!project.contract?.prestataireSigned },
    { label: "Dépôt Caution Définitive (SM)", completed: !!project.contract?.finalGuaranteeUrl },
    { label: "Ordre de Service (SM)", completed: !!project.contract?.serviceOrderUrl },
  ].filter(Boolean) as { label: string; completed: boolean; rejected?: boolean }[];


  return (
    <div className="space-y-4">
      {/* {recentCeComment && (
        <Alert variant="default" className="border-l-4 border-l-blue-500">
          <AlertTitle>Commentaire de la Commission d'Évaluation</AlertTitle>
          <AlertDescription>
            <p className="font-medium">{recentCeComment.userName} ({recentCeComment.role})</p>
            <p className="mt-2 italic">"{recentCeComment.details}"</p>
            <p className="text-xs mt-2 text-muted-foreground">
              Posté le {formatDateTime(recentCeComment.timestamp, 'd MMMM yyyy')}
            </p>
          </AlertDescription>
        </Alert>
      )} */}
      
      {/* Display SB revision comments if budget was rejected */}
      {project.contract?.budgetApproved === false && project.dao.revisions && project.dao.revisions.length > 0 && (() => {
        // Find the latest SB revision
        const sbRevisions = project.dao.revisions.filter(r => r.from === 'SB');
        if (sbRevisions.length > 0) {
          // Get the most recent SB revision (last in the array since they're added chronologically)
          const latestSbRevision = sbRevisions[sbRevisions.length - 1];
          
          return (
            <Alert variant="destructive" className="border-l-4 border-l-destructive">
              <AlertTitle>Commentaires du Service Budgétaire (SB)</AlertTitle>
              <AlertDescription>
                <p className="mt-2 italic">"{latestSbRevision.comment}"</p>
                <p className="text-xs mt-2 text-muted-foreground">
                  Posté le {formatDateTime(latestSbRevision.date, 'd MMMM yyyy')}
                </p>
              </AlertDescription>
            </Alert>
          );
        }
        return null;
      })()}
      
      {/* <h4 className="font-semibold">Workflow de Contractualisation</h4> */}
      <div className="p-4 border rounded-lg space-y-4">
        <Alert>
          <AlertTitle>Suivi de la Contractualisation</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-5 mt-2 space-y-1 text-sm">
              {contractSteps.map(step => (
                <li 
                  key={step.label} 
                  className={cn(
                    step.completed && 'text-success line-through',
                    step.rejected && 'text-destructive font-semibold'
                  )}
                >
                  {step.label}
                  {step.rejected && (
                    <span className="ml-2 text-xs bg-destructive/10 text-destructive px-1.5 py-0.5 rounded">
                      Rejeté
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          {project.contract?.budgetApproved && !project.contract?.marketApproved && (
            <ActionDialogWithDate
                triggerButton={<Button loading={isLoading}><Check className="mr-2" />Approuver le Marché</Button>}
                title="Approuver le marché ?"
                description="Vous êtes sur le point d'approuver le marché."
                onConfirm={handleApproveMarket}
                lastActionDate={lastActionDate}
                isLoading={isLoading}
            />
          )}

          {visaRequired && project.contract?.marketApproved && !project.contract?.marketVisa && (
            <ActionDialogWithDate
                triggerButton={<Button loading={isLoading}><CheckSquare className="mr-2" />Viser le Marché</Button>}
                title="Viser le marché ?"
                description="Vous êtes sur le point d'appliquer un visa sur le marché."
                onConfirm={handleVisaMarket}
                lastActionDate={lastActionDate}
                isLoading={isLoading}
            />
          )}

          {!project.contract?.approvalNotified &&
            ((visaRequired && project.contract?.marketVisa) || (!visaRequired && project.contract?.marketApproved)) &&
          (
            <ActionDialogWithDate
                triggerButton={<Button loading={isLoading}><Send className="mr-2" />Notifier l'approbation au titulaire</Button>}
                title="Notifier l'approbation ?"
                description="Une notification sera envoyée au titulaire du marché."
                onConfirm={handleNotifyApproval}
                lastActionDate={lastActionDate}
                isLoading={isLoading}
            />
          )}

          {project.contract?.approvalNotified && !project.contract?.prestataireSigned && (
            <ActionDialogWithDate
                triggerButton={<Button loading={isLoading}><FileSignature className="mr-2 h-4 w-4" />Confirmer Remise Marché</Button>}
                title="Confirmer la remise ?"
                description="Vous confirmez que le marché a été remis au prestataire pour signature."
                onConfirm={handleConfirmMarketHandover}
                lastActionDate={lastActionDate}
                isLoading={isLoading}
            />
          )}

          {project.contract?.prestataireSigned && !project.contract?.finalGuaranteeUrl && (
            <ActionDialogWithDate
                triggerButton={<Button loading={isLoading}><ShieldCheck className="mr-2 h-4 w-4" />Confirmer Dépôt Caution</Button>}
                title="Confirmer le dépôt ?"
                description="Vous confirmez le dépôt de la caution définitive par le prestataire."
                onConfirm={handleConfirmFinalGuarantee}
                lastActionDate={lastActionDate}
                isLoading={isLoading}
            />
          )}

          {project.contract?.finalGuaranteeUrl && !project.contract.serviceOrderUrl && (
             <ActionDialogWithDate
                triggerButton={<Button variant="success" disabled={!project.contract?.prestataireSigned || !project.contract?.finalGuaranteeUrl} loading={isLoading}><CheckCheck className="mr-2 h-4 w-4" />Élaborer l'Ordre de Service</Button>}
                title="Démarrer l'exécution ?"
                description="Un ordre de service sera émis et le prestataire sera notifié pour commencer les travaux. Le projet passera à l'étape 'Exécution'."
                onConfirm={handleStartExecution}
                lastActionDate={lastActionDate}
                isLoading={isLoading}
            />
          )}
        </div>
      </div>
    </div>
  );
}
