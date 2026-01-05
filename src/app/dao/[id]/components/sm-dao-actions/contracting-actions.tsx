
'use client';

import { Button } from "@/components/ui/button";
import { Check, Send, CheckSquare, ShieldCheck, CheckCheck, FileSignature, AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import type { Project } from "@/lib/types";
import { PROJECT_STAGES } from "@/lib/organization";
import { useMemo } from "react";
import { ActionDialogWithDate } from "@/components/shared/action-dialog-with-date";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { formatDateTime } from "@/lib/formatDateTime";

interface ContractingActionsProps {
  project: Project;
  handleHolderSignature: (actionDate: Date, marketId: string) => void;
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
  handleHolderSignature,
  handleApproveMarket,
  handleVisaMarket,
  handleNotifyApproval,
  handleConfirmMarketHandover,
  handleConfirmFinalGuarantee,
  handleStartExecution,
  isLoading
}: ContractingActionsProps) {
  const activeMarkets = useMemo(
    () => project.markets?.filter(m => m.stage !== PROJECT_STAGES.CLOSED) || [],
    [project.markets]
  );

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);
  console.log(project.markets);

  // Find the most recent CE comment from history
  const recentCeComment = useMemo(() => {
    // Look for the most recent CE validation with details
    const ceEvents = project.history
      .filter(h => h.action.includes('DAO_VALIDATED_CE') && h.details)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return ceEvents.length > 0 ? ceEvents[0] : null;
  }, [project.history]);

  // Calculate if visa is required based on awarded bid amounts (>= 1,000,000)
  const getVisaRequired = (market: typeof activeMarkets[0]): boolean => {
    const marketLots = market.lots || [];
    const totalAwarded = marketLots.reduce((sum, lot) => {
      const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
      return sum + (typeof bid?.amount === 'number' ? bid.amount : 0);
    }, 0);
    return totalAwarded >= 1000000;
  };

  const contractSteps = [
    { label: "Signature Technique (ST)", completed: !!project.contract?.signedByST },
    {
      label: "Engagement Budgétaire (SB)",
      completed: !!project.contract?.budgetApproved,
      rejected: project.contract?.budgetApproved === false
    },
    { label: "Approbation Marché (SM)", completed: !!project.contract?.marketApproved },
    { label: "Notification au Prestataire (SM)", completed: !!project.contract?.approvalNotified },
    { label: "Remise du Marché (SM)", completed: !!project.contract?.prestataireSigned },
    { label: "Dépôt Caution Définitive (SM)", completed: !!project.contract?.finalGuaranteeUrl },
    { label: "Ordre de Service (SM)", completed: !!project.contract?.serviceOrderUrl },
  ].filter(Boolean) as { label: string; completed: boolean; rejected?: boolean }[];

  console.log(project.contract);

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
            {activeMarkets.length > 0 ? (
              <div className="mt-2 space-y-4">
                {activeMarkets.map(market => {
                  console.log(market);

                  const marketLots = market.lots || [];
                  const awardedCompanies = Array.from(new Set(
                    marketLots.map(lot => {
                      const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                      return bid?.companyName || 'N/A';
                    })
                  )).join(', ');

                  const marketSteps = [
                    { label: "Signature du Titulaire (SM)", completed: !!market.contract?.signedByHolder },
                    { label: "Signature Technique (ST)", completed: !!market.contract?.signedByST },
                    { label: "Approbation Marché (SM)", completed: !!market.contract?.marketApproved },
                    {
                      label: "Engagement Budgétaire (SB)",
                      completed: !!market.contract?.budgetApproved,
                      rejected: market.contract?.budgetApproved === false && !!market.contract?.budgetRejectionReason
                    },
                    getVisaRequired(market) ? { label: "Visa Marché (SM)", completed: !!market.contract?.marketVisa } : null,
                    { label: "Notification au Prestataire (SM)", completed: !!market.contract?.approvalNotified },
                    { label: "Remise du Marché (SM)", completed: !!market.contract?.prestataireSigned },
                    { label: "Dépôt Caution Définitive (SM)", completed: !!market.contract?.finalGuaranteeUrl },
                    { label: "Ordre de Service (SM)", completed: !!market.contract?.serviceOrderUrl },
                  ].filter(Boolean) as { label: string; completed: boolean; rejected?: boolean }[];

                  // Determine which action is next for this market
                  const marketId = market.id || market.reference || '';
                  const contract = market.contract;
                  const needsHolderSignature = !contract?.signedByHolder;
                  const needsApproval = contract?.signedByHolder && contract?.signedByST && !contract?.marketApproved;
                  const visaRequired = getVisaRequired(market);
                  const needsBudgetApproval = contract?.marketApproved && !contract?.budgetApproved;
                  const needsVisa = visaRequired && contract?.budgetApproved && !contract?.marketVisa;
                  const needsNotification = !contract?.approvalNotified &&
                    ((visaRequired && contract?.marketVisa) || (!visaRequired && contract?.budgetApproved));
                  const needsHandover = contract?.approvalNotified && !contract?.prestataireSigned;
                  const needsGuarantee = contract?.prestataireSigned && !contract?.finalGuaranteeUrl;
                  const needsServiceOrder = contract?.finalGuaranteeUrl && !contract?.serviceOrderUrl;
                  const hasAction = needsHolderSignature || needsApproval || needsVisa || needsNotification || needsHandover || needsGuarantee || needsServiceOrder;

                  return (
                    <div key={market.id || market.reference} className="border-l-2 border-primary/30 pl-3 pb-3 space-y-2">
                      <div>
                        <p className="font-medium text-sm">{market.reference}</p>
                        <p className="text-xs text-muted-foreground">{awardedCompanies}</p>
                      </div>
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
                      {hasAction && (
                        <div className="flex flex-wrap gap-2 pt-2">
                          {needsHolderSignature && (
                            <ActionDialogWithDate
                              triggerButton={<Button size="sm" loading={isLoading}><FileSignature className="mr-1 h-3 w-3" />Signer par le Titulaire</Button>}
                              title={`Signature du Titulaire ${market.reference} ?`}
                              description="Vous êtes sur le point de valider la signature du titulaire."
                              onConfirm={(date) => handleHolderSignature(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsApproval && (
                            <ActionDialogWithDate
                              triggerButton={<Button size="sm" loading={isLoading}><Check className="mr-1 h-3 w-3" />Approuver le Marché</Button>}
                              title={`Approuver ${market.reference} ?`}
                              description="Vous êtes sur le point d'approuver ce marché."
                              onConfirm={(date) => handleApproveMarket(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsVisa && (
                            <ActionDialogWithDate
                              triggerButton={<Button size="sm" loading={isLoading}><CheckSquare className="mr-1 h-3 w-3" />Viser le Marché</Button>}
                              title={`Viser ${market.reference} ?`}
                              description="Vous êtes sur le point d'appliquer un visa."
                              onConfirm={(date) => handleVisaMarket(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsNotification && (
                            <ActionDialogWithDate
                              triggerButton={<Button size="sm" loading={isLoading}><Send className="mr-1 h-3 w-3" />Notifier l'Approbation</Button>}
                              title={`Notifier ${market.reference} ?`}
                              description="Une notification sera envoyée au titulaire."
                              onConfirm={(date) => handleNotifyApproval(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsHandover && (
                            <ActionDialogWithDate
                              triggerButton={<Button size="sm" loading={isLoading}><FileSignature className="mr-1 h-3 w-3" />Confirmer Remise Marché</Button>}
                              title={`Confirmer remise ${market.reference} ?`}
                              description="Vous confirmez que le marché a été remis au prestataire."
                              onConfirm={(date) => handleConfirmMarketHandover(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsGuarantee && (
                            <ActionDialogWithDate
                              triggerButton={<Button size="sm" loading={isLoading}><ShieldCheck className="mr-1 h-3 w-3" />Confirmer Dépôt Caution</Button>}
                              title={`Confirmer caution ${market.reference} ?`}
                              description="Vous confirmez le dépôt de la caution définitive."
                              onConfirm={(date) => handleConfirmFinalGuarantee(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsServiceOrder && (
                            <ActionDialogWithDate
                              triggerButton={<Button size="sm" variant="success" loading={isLoading}><CheckCheck className="mr-1 h-3 w-3" />Émettre Ordre Service</Button>}
                              title={`Démarrer exécution ${market.reference} ?`}
                              description="Un ordre de service sera émis pour ce marché."
                              onConfirm={(date) => handleStartExecution(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}
                        </div>
                      )}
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
      </div>
    </div>
  );
}
