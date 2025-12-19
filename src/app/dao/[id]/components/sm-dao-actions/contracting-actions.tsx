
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
  handleApproveMarket: (actionDate: Date, marketId: string) => void;
  handleVisaMarket: (actionDate: Date, marketId: string) => void;
  handleNotifyApproval: (actionDate: Date, marketId: string) => void;
  handleConfirmMarketHandover: (actionDate: Date, marketId: string) => void;
  handleConfirmFinalGuarantee: (actionDate: Date, marketId: string) => void;
  handleStartExecution: (actionDate: Date, marketId: string) => void;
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
            {project.markets && project.markets.length > 0 ? (
              <div className="mt-2 space-y-4">
                {project.markets.map(market => {
                  const marketLots = project.dao.lots.filter(lot => market.lotIds?.includes(lot.id!));
                  const awardedCompanies = marketLots.map(lot => {
                    const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                    return bid?.companyName || 'N/A';
                  }).join(', ');

                  const marketSteps = [
                    { label: "Signature Technique (ST)", completed: !!market.contract?.signedByST },
                    {
                      label: "Engagement Budgétaire (SB)",
                      completed: !!market.contract?.budgetApproved,
                      rejected: market.contract?.budgetApproved === false && !!market.contract?.budgetRejectionReason
                    },
                    { label: "Approbation Marché (SM)", completed: !!market.contract?.marketApproved },
                    visaRequired ? { label: "Visa Marché (SM)", completed: !!market.contract?.marketVisa } : null,
                    { label: "Notification au Prestataire (SM)", completed: !!market.contract?.approvalNotified },
                    { label: "Remise du Marché (SM)", completed: !!market.contract?.prestataireSigned },
                    { label: "Dépôt Caution Définitive (SM)", completed: !!market.contract?.finalGuaranteeUrl },
                    { label: "Ordre de Service (SM)", completed: !!market.contract?.serviceOrderUrl },
                  ].filter(Boolean) as { label: string; completed: boolean; rejected?: boolean }[];

                  return (
                    <div key={market.id || market.reference} className="border-l-2 border-primary/30 pl-3">
                      <p className="font-medium text-sm">{market.reference}</p>
                      <p className="text-xs text-muted-foreground mb-2">{awardedCompanies}</p>
                      <ul className="list-disc pl-5 space-y-0.5 text-xs">
                        {marketSteps.map(step => (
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
                    </div>
                  );
                })}
              </div>
            ) : (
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
            )}
          </AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          {/* Show action buttons for each market based on its state */}
          {project.markets && project.markets.length > 0 ? (
            <div className="w-full space-y-3">
              {project.markets.map(market => {
                const marketId = market.id || market.reference;
                const marketLots = project.dao.lots.filter(lot => market.lotIds?.includes(lot.id!));
                const awardedCompany = marketLots.map(lot => {
                  const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                  return bid?.companyName || 'N/A';
                }).join(', ');

                // Determine which action is next for this market
                const contract = market.contract;
                const needsApproval = contract?.budgetApproved && !contract?.marketApproved;
                const needsVisa = visaRequired && contract?.marketApproved && !contract?.marketVisa;
                const needsNotification = !contract?.approvalNotified &&
                  ((visaRequired && contract?.marketVisa) || (!visaRequired && contract?.marketApproved));
                const needsHandover = contract?.approvalNotified && !contract?.prestataireSigned;
                const needsGuarantee = contract?.prestataireSigned && !contract?.finalGuaranteeUrl;
                const needsServiceOrder = contract?.finalGuaranteeUrl && !contract?.serviceOrderUrl;
                const hasAction = needsApproval || needsVisa || needsNotification || needsHandover || needsGuarantee || needsServiceOrder;

                if (!hasAction) return null;

                return (
                  <div key={marketId} className="flex items-center gap-2 p-2 bg-muted/30 rounded">
                    <span className="text-sm font-medium min-w-[100px]">{market.reference}</span>
                    <span className="text-xs text-muted-foreground flex-1">{awardedCompany}</span>

                    {needsApproval && (
                      <ActionDialogWithDate
                        triggerButton={<Button size="sm" loading={isLoading}><Check className="mr-1 h-3 w-3" />Approuver</Button>}
                        title={`Approuver ${market.reference} ?`}
                        description="Vous êtes sur le point d'approuver ce marché."
                        onConfirm={(date) => handleApproveMarket(date, marketId)}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                      />
                    )}

                    {needsVisa && (
                      <ActionDialogWithDate
                        triggerButton={<Button size="sm" loading={isLoading}><CheckSquare className="mr-1 h-3 w-3" />Viser</Button>}
                        title={`Viser ${market.reference} ?`}
                        description="Vous êtes sur le point d'appliquer un visa."
                        onConfirm={(date) => handleVisaMarket(date, marketId)}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                      />
                    )}

                    {needsNotification && (
                      <ActionDialogWithDate
                        triggerButton={<Button size="sm" loading={isLoading}><Send className="mr-1 h-3 w-3" />Notifier</Button>}
                        title={`Notifier ${market.reference} ?`}
                        description="Une notification sera envoyée au titulaire."
                        onConfirm={(date) => handleNotifyApproval(date, marketId)}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                      />
                    )}

                    {needsHandover && (
                      <ActionDialogWithDate
                        triggerButton={<Button size="sm" loading={isLoading}><FileSignature className="mr-1 h-3 w-3" />Remise</Button>}
                        title={`Confirmer remise ${market.reference} ?`}
                        description="Vous confirmez que le marché a été remis au prestataire."
                        onConfirm={(date) => handleConfirmMarketHandover(date, marketId)}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                      />
                    )}

                    {needsGuarantee && (
                      <ActionDialogWithDate
                        triggerButton={<Button size="sm" loading={isLoading}><ShieldCheck className="mr-1 h-3 w-3" />Caution</Button>}
                        title={`Confirmer caution ${market.reference} ?`}
                        description="Vous confirmez le dépôt de la caution définitive."
                        onConfirm={(date) => handleConfirmFinalGuarantee(date, marketId)}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                      />
                    )}

                    {needsServiceOrder && (
                      <ActionDialogWithDate
                        triggerButton={<Button size="sm" variant="success" loading={isLoading}><CheckCheck className="mr-1 h-3 w-3" />Ordre Service</Button>}
                        title={`Démarrer exécution ${market.reference} ?`}
                        description="Un ordre de service sera émis pour ce marché."
                        onConfirm={(date) => handleStartExecution(date, marketId)}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Aucun marché disponible.</p>
          )}
        </div>
      </div>
    </div>
  );
}
