'use client';

import { Button } from '@/components/ui/button';
import { CE_FULL_NAME } from '@/lib/organization';
import { startOfDay } from 'date-fns';
import { actionDateDisabled } from '@/lib/action-date';
import { useReferenceCheck, referenceCheckMessage } from '@/hooks/use-reference-check';
import {
  Check,
  Send,
  CheckSquare,
  ShieldCheck,
  CheckCheck,
  FileSignature,
  AlertTriangle,
  CalendarIcon,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import type { Project } from '@/lib/types';
import { PROJECT_STAGES, HISTORY_ACTIONS } from '@/lib/organization';
import { useMemo, useState } from 'react';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { formatDateTime } from '@/lib/formatDateTime';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
interface ContractingActionsProps {
  project: Project;
  handleHolderSignature: (actionDate: Date, marketId: string, reference?: string) => void;
  handleApproveMarket: (actionDate: Date, marketId: string) => void;
  handleVisaMarket: (actionDate: Date, marketId: string) => void;
  handleNotifyApproval: (actionDate: Date, marketId: string) => void;
  handleConfirmMarketHandover: (actionDate: Date, marketId: string) => void;
  handleConfirmFinalGuarantee: (actionDate: Date, marketId: string) => void;
  handleStartExecution: (osNotificationDate: Date, osEffectiveDate: Date, marketId: string) => void;
  isLoading: boolean;
}

// Internal component for OS action with two date pickers
interface OsActionDialogProps {
  marketReference: string;
  marketId: string;
  handleStartExecution: (osNotificationDate: Date, osEffectiveDate: Date, marketId: string) => void;
  lastActionDate: Date;
  isLoading: boolean;
}

function OsActionDialog({
  marketReference,
  marketId,
  handleStartExecution,
  lastActionDate,
  isLoading,
}: OsActionDialogProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [osNotificationDate, setOsNotificationDate] = useState<Date | undefined>();
  const [osEffectiveDate, setOsEffectiveDate] = useState<Date | undefined>();
  const [isNotificationDatePickerOpen, setIsNotificationDatePickerOpen] = useState(false);
  const [isEffectiveDatePickerOpen, setIsEffectiveDatePickerOpen] = useState(false);

  const handleDialogOpen = (open: boolean) => {
    if (open) {
      const today = new Date();
      const defaultDate = today;
      setOsNotificationDate(defaultDate);
      setOsEffectiveDate(defaultDate);
    }
    setIsDialogOpen(open);
  };

  const handleConfirm = () => {
    if (osNotificationDate && osEffectiveDate) {
      handleStartExecution(osNotificationDate, osEffectiveDate, marketId);
      setIsDialogOpen(false);
    }
  };

  return (
    <Dialog open={isDialogOpen} onOpenChange={handleDialogOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="success" loading={isLoading}>
          <CheckCheck className="mr-1 h-3 w-3" />
          Émettre Ordre Service
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Démarrer exécution {marketReference} ?</DialogTitle>
          <DialogDescription>
            Un ordre de service sera émis pour ce marché. Veuillez renseigner les dates.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Date de notification OS</Label>
            <Popover open={isNotificationDatePickerOpen} onOpenChange={setIsNotificationDatePickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant={'outline'}
                  className={cn(
                    'w-full justify-start text-left font-normal',
                    !osNotificationDate && 'text-muted-foreground'
                  )}
                  disabled={isLoading}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {osNotificationDate ? (
                    format(osNotificationDate, 'd MMMM yyyy', { locale: fr })
                  ) : (
                    <span>Choisir une date</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar
                  disabled={actionDateDisabled(lastActionDate)}
                  mode="single"
                  selected={osNotificationDate}
                  onSelect={d => {
                    if (d) setOsNotificationDate(d);
                    setIsNotificationDatePickerOpen(false);
                  }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-2">
            <Label>Date de commencement des travaux (effet de service)</Label>
            <Popover open={isEffectiveDatePickerOpen} onOpenChange={setIsEffectiveDatePickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant={'outline'}
                  className={cn(
                    'w-full justify-start text-left font-normal',
                    !osEffectiveDate && 'text-muted-foreground'
                  )}
                  disabled={isLoading}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {osEffectiveDate ? (
                    format(osEffectiveDate, 'd MMMM yyyy', { locale: fr })
                  ) : (
                    <span>Choisir une date</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar
                  disabled={(d: Date) => !!osNotificationDate && d < startOfDay(osNotificationDate)}
                  mode="single"
                  selected={osEffectiveDate}
                  onSelect={d => {
                    if (d) setOsEffectiveDate(d);
                    setIsEffectiveDatePickerOpen(false);
                  }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={isLoading}>
              Annuler
            </Button>
          </DialogClose>
          <Button
            onClick={handleConfirm}
            variant="success"
            loading={isLoading}
            disabled={!osNotificationDate || !osEffectiveDate || isLoading}
          >
            Confirmer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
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
  isLoading,
}: ContractingActionsProps) {
  // State for holder signature dialog
  const [holderSignatureDialogOpen, setHolderSignatureDialogOpen] = useState(false);
  const [holderSignatureMarketId, setHolderSignatureMarketId] = useState<string | null>(null);
  const [holderSignatureDate, setHolderSignatureDate] = useState<Date | null>(new Date());
  const [holderSignatureReference, setHolderSignatureReference] = useState('');
  const marketReferenceCheck = useReferenceCheck(
    'market',
    holderSignatureReference,
    holderSignatureMarketId ?? undefined
  );
  const marketReferenceMessage = referenceCheckMessage(marketReferenceCheck, 'market');
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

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

  // Find the most recent CE comment from history
  const recentCeComment = useMemo(() => {
    // Look for the most recent CE validation with details
    const ceEvents = project.history
      .filter(h => h.action.includes('DAO_VALIDATED_CE') && h.details)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return ceEvents.length > 0 ? ceEvents[0] : null;
  }, [project.history]);

  // Calculate if visa is required based on awarded bid amounts (>= 1,000,000)
  const getVisaRequired = (market: (typeof activeMarkets)[0]): boolean => {
    const marketLots = market.lots || [];
    const totalAwarded = marketLots.reduce((sum, lot) => {
      const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
      return sum + (typeof bid?.amount === 'number' ? bid.amount : 0);
    }, 0);
    return totalAwarded >= 1000000;
  };

  const getActionDate = (action: string, marketId?: string) => {
    const event = project.history
      .filter(h => h.action === action && (!marketId || h.marketId === marketId))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
    return event?.actionDate || event?.timestamp;
  };

  const ContractStepsList = ({
    steps,
    listClassName = 'list-disc pl-5 space-y-0.5 text-xs',
  }: {
    steps: any[];
    listClassName?: string;
  }) => (
    <ul className={listClassName}>
      {steps.map(step => (
        <li
          key={step.label}
          className={cn(
            step.completed && 'text-success font-medium',
            step.rejected && 'text-destructive font-semibold'
          )}
        >
          <div className="flex items-center gap-2">
            {step.completed ? <Check className="h-3 w-3" /> : <div className="h-3 w-3 border rounded-full" />}
            <span>{step.label}</span>
            {step.completed && step.date && (
              <span className="text-muted-foreground font-normal ml-2 italic">
                (le {formatDateTime(step.date, 'dd/MM/yyyy')})
              </span>
            )}
          </div>
          {step.rejected && (
            <span className="ml-5 text-xs bg-destructive/10 text-destructive px-1.5 py-0.5 rounded">Rejeté</span>
          )}
        </li>
      ))}
    </ul>
  );

  const contractSteps = [
    {
      label: 'Signature Technique (ST)',
      completed: !!project.contract?.signedByST,
      date: getActionDate(HISTORY_ACTIONS.CONTRACT_SIGNED_ST),
    },
    {
      label: 'Engagement Budgétaire (SB)',
      completed: !!project.contract?.budgetApproved,
      rejected: project.contract?.budgetApproved === false,
      date: getActionDate(HISTORY_ACTIONS.BUDGET_APPROVED) || getActionDate('Engagement budgétaire approuvé'),
    },
    {
      label: 'Approbation Marché (SM)',
      completed: !!project.contract?.marketApproved,
      date: getActionDate(HISTORY_ACTIONS.MARKET_APPROVED_SM),
    },
    {
      label: 'Notification au Prestataire (SM)',
      completed: !!project.contract?.approvalNotified,
      date: getActionDate(HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER),
    },
    {
      label: 'Remise du Marché (SM)',
      completed: !!project.contract?.prestataireSigned,
      date: getActionDate(HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED),
    },
    {
      label: 'Dépôt Caution Définitive (SM)',
      completed: !!project.contract?.finalGuaranteeUrl,
      date: getActionDate(HISTORY_ACTIONS.FINAL_GUARANTEE_CONFIRMED),
    },
    {
      label: 'Ordre de Service (SM)',
      completed: !!project.contract?.serviceOrderUrl,
      date: getActionDate(HISTORY_ACTIONS.SERVICE_ORDER_ISSUED),
    },
  ].filter(Boolean) as { label: string; completed: boolean; rejected?: boolean; date?: Date | string }[];

  return (
    <div className="space-y-4">
      {/* {recentCeComment && (
        <Alert variant="default" className="border-l-4 border-l-blue-500">
          <AlertTitle>Commentaire du {CE_FULL_NAME}</AlertTitle>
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
      {project.contract?.budgetApproved === false &&
        project.dao.revisions &&
        project.dao.revisions.length > 0 &&
        (() => {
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
                  const marketLots = market.lots || [];
                  const awardedCompanies = Array.from(
                    new Set(
                      marketLots.map(lot => {
                        const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                        return bid?.companyName || 'N/A';
                      })
                    )
                  ).join(', ');

                  const marketId = market.id || market.reference || '';

                  const marketSteps = [
                    {
                      label: 'Signature du Titulaire (SM)',
                      completed: !!market.contract?.signedByHolder,
                      date: getActionDate(HISTORY_ACTIONS.MARKET_SIGNED_HOLDER, market.id),
                    },
                    {
                      label: 'Signature Technique (ST)',
                      completed: !!market.contract?.signedByST,
                      date: getActionDate(HISTORY_ACTIONS.CONTRACT_SIGNED_ST, market.id),
                    },
                    {
                      label: 'Approbation Marché (SM)',
                      completed: !!market.contract?.marketApproved,
                      date: getActionDate(HISTORY_ACTIONS.MARKET_APPROVED_SM, market.id),
                    },
                    {
                      label: 'Engagement Budgétaire (SB)',
                      completed: !!market.contract?.budgetApproved,
                      rejected: market.contract?.budgetApproved === false && !!market.contract?.budgetRejectionReason,
                      date:
                        getActionDate(HISTORY_ACTIONS.BUDGET_APPROVED, market.id) ||
                        getActionDate('Engagement budgétaire approuvé', market.id),
                    },
                    getVisaRequired(market)
                      ? {
                          label: 'Visa Marché (SM)',
                          completed: !!market.contract?.marketVisa,
                          date: getActionDate(HISTORY_ACTIONS.MARKET_VISA_SM, market.id),
                        }
                      : null,
                    {
                      label: 'Notification au Prestataire (SM)',
                      completed: !!market.contract?.approvalNotified,
                      date: getActionDate(HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER, market.id),
                    },
                    {
                      label: 'Remise du Marché (SM)',
                      completed: !!market.contract?.prestataireSigned,
                      date: getActionDate(HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED, market.id),
                    },
                    {
                      label: 'Dépôt Caution Définitive (SM)',
                      completed: !!market.contract?.finalGuaranteeUrl,
                      date: getActionDate(HISTORY_ACTIONS.FINAL_GUARANTEE_CONFIRMED, market.id),
                    },
                    {
                      label: 'Ordre de Service (SM)',
                      completed: !!market.contract?.serviceOrderUrl,
                      date: getActionDate(HISTORY_ACTIONS.SERVICE_ORDER_ISSUED, market.id),
                    },
                  ].filter(Boolean) as {
                    label: string;
                    completed: boolean;
                    rejected?: boolean;
                    date?: Date | string;
                  }[];

                  // Determine which action is next for this market
                  const contract = market.contract;
                  const needsHolderSignature = !contract?.signedByHolder;
                  const needsApproval = contract?.signedByHolder && contract?.signedByST && !contract?.marketApproved;
                  const visaRequired = getVisaRequired(market);
                  const needsBudgetApproval = contract?.marketApproved && !contract?.budgetApproved;
                  const needsVisa = visaRequired && contract?.budgetApproved && !contract?.marketVisa;
                  const needsNotification =
                    !contract?.approvalNotified &&
                    ((visaRequired && contract?.marketVisa) || (!visaRequired && contract?.budgetApproved));
                  const needsHandover = contract?.approvalNotified && !contract?.prestataireSigned;
                  const needsGuarantee = contract?.prestataireSigned && !contract?.finalGuaranteeUrl;
                  const needsServiceOrder = contract?.finalGuaranteeUrl && !contract?.serviceOrderUrl;
                  const hasAction =
                    needsHolderSignature ||
                    needsApproval ||
                    needsVisa ||
                    needsNotification ||
                    needsHandover ||
                    needsGuarantee ||
                    needsServiceOrder;

                  return (
                    <div
                      key={market.id || market.reference}
                      className="border-l-2 border-primary/30 pl-3 pb-3 space-y-2"
                    >
                      <div>
                        <p className="font-medium text-sm">{market.reference}</p>
                        <p className="text-xs text-muted-foreground">{awardedCompanies}</p>
                      </div>
                      <ContractStepsList steps={marketSteps} />
                      {hasAction && (
                        <div className="flex flex-wrap gap-2 pt-2">
                          {needsHolderSignature && (
                            <Dialog
                              open={holderSignatureDialogOpen && holderSignatureMarketId === marketId}
                              onOpenChange={open => {
                                setHolderSignatureDialogOpen(open);
                                if (open) {
                                  const today = new Date();
                                  setHolderSignatureDate(today);
                                }
                                if (!open) {
                                  setHolderSignatureDate(new Date());
                                  setHolderSignatureReference('');
                                  setIsDatePickerOpen(false);
                                }
                              }}
                            >
                              <DialogTrigger asChild>
                                <Button
                                  size="sm"
                                  loading={isLoading}
                                  onClick={() => {
                                    setHolderSignatureMarketId(marketId);
                                    setHolderSignatureDialogOpen(true);
                                  }}
                                >
                                  <FileSignature className="mr-1 h-3 w-3" />
                                  Signer par le Titulaire
                                </Button>
                              </DialogTrigger>
                              <DialogContent>
                                <DialogHeader>
                                  <DialogTitle>Signature du Titulaire {market.reference}</DialogTitle>
                                  <DialogDescription>
                                    Vous êtes sur le point de valider la signature du titulaire et d'assigner la
                                    référence de marché.
                                  </DialogDescription>
                                </DialogHeader>
                                <div className="space-y-4">
                                  <div className="space-y-1">
                                    <Label htmlFor="market-reference">
                                      Référence du marché <span className="text-destructive">*</span>
                                    </Label>
                                    <Input
                                      id="market-reference"
                                      placeholder="Entrez la référence du marché"
                                      value={holderSignatureReference}
                                      onChange={e => setHolderSignatureReference(e.target.value)}
                                      aria-describedby="market-reference-help market-reference-check"
                                      aria-invalid={marketReferenceCheck.status === 'taken'}
                                      required
                                    />
                                    <p id="market-reference-help" className="text-xs text-muted-foreground">
                                      La référence du marché est obligatoire et unique.
                                    </p>
                                    {marketReferenceMessage && (
                                      <p
                                        id="market-reference-check"
                                        role={marketReferenceCheck.status === 'taken' ? 'alert' : 'status'}
                                        className={cn(
                                          'text-xs',
                                          marketReferenceCheck.status === 'taken'
                                            ? 'text-destructive'
                                            : 'text-muted-foreground'
                                        )}
                                      >
                                        {marketReferenceMessage}
                                      </p>
                                    )}
                                  </div>
                                  <div className="space-y-1">
                                    <Label>Date de l'action</Label>
                                    <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                      <PopoverTrigger asChild>
                                        <Button
                                          variant="outline"
                                          className={cn(
                                            'w-full justify-start text-left font-normal',
                                            !holderSignatureDate && 'text-muted-foreground'
                                          )}
                                        >
                                          <CalendarIcon className="mr-2 h-4 w-4" />
                                          {holderSignatureDate ? (
                                            format(holderSignatureDate, 'd MMMM yyyy', { locale: fr })
                                          ) : (
                                            <span>Choisir une date</span>
                                          )}
                                        </Button>
                                      </PopoverTrigger>
                                      <PopoverContent className="w-auto p-0">
                                        <Calendar
                                          disabled={actionDateDisabled(lastActionDate)}
                                          mode="single"
                                          selected={holderSignatureDate || undefined}
                                          onSelect={d => {
                                            if (d) setHolderSignatureDate(d);
                                            setIsDatePickerOpen(false);
                                          }}
                                          initialFocus
                                        />
                                      </PopoverContent>
                                    </Popover>
                                  </div>
                                </div>
                                <DialogFooter>
                                  <DialogClose asChild>
                                    <Button variant="outline">Annuler</Button>
                                  </DialogClose>
                                  <DialogClose asChild>
                                    <Button
                                      disabled={
                                        !holderSignatureDate ||
                                        !holderSignatureReference.trim() ||
                                        marketReferenceCheck.status === 'taken' ||
                                        marketReferenceCheck.status === 'checking' ||
                                        isLoading
                                      }
                                      onClick={() => {
                                        if (holderSignatureDate && holderSignatureReference.trim()) {
                                          handleHolderSignature(
                                            holderSignatureDate,
                                            marketId,
                                            holderSignatureReference
                                          );
                                        }
                                      }}
                                    >
                                      Confirmer la Signature
                                    </Button>
                                  </DialogClose>
                                </DialogFooter>
                              </DialogContent>
                            </Dialog>
                          )}

                          {needsApproval && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" loading={isLoading}>
                                  <Check className="mr-1 h-3 w-3" />
                                  Approuver le Marché
                                </Button>
                              }
                              title={`Approuver ${market.reference} ?`}
                              description="Vous êtes sur le point d'approuver ce marché."
                              onConfirm={date => handleApproveMarket(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsVisa && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" loading={isLoading}>
                                  <CheckSquare className="mr-1 h-3 w-3" />
                                  Viser le Marché
                                </Button>
                              }
                              title={`Viser ${market.reference} ?`}
                              description="Vous êtes sur le point d'appliquer un visa."
                              onConfirm={date => handleVisaMarket(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsNotification && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" loading={isLoading}>
                                  <Send className="mr-1 h-3 w-3" />
                                  Notifier l'Approbation
                                </Button>
                              }
                              title={`Notifier ${market.reference} ?`}
                              description="Une notification sera envoyée au titulaire."
                              onConfirm={date => handleNotifyApproval(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsHandover && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" loading={isLoading}>
                                  <FileSignature className="mr-1 h-3 w-3" />
                                  Confirmer Remise Marché
                                </Button>
                              }
                              title={`Confirmer remise ${market.reference} ?`}
                              description="Vous confirmez que le marché a été remis au prestataire."
                              onConfirm={date => handleConfirmMarketHandover(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsGuarantee && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" loading={isLoading}>
                                  <ShieldCheck className="mr-1 h-3 w-3" />
                                  Confirmer Dépôt Caution
                                </Button>
                              }
                              title={`Confirmer caution ${market.reference} ?`}
                              description="Vous confirmez le dépôt de la caution définitive."
                              onConfirm={date => handleConfirmFinalGuarantee(date, marketId)}
                              lastActionDate={lastActionDate}
                              isLoading={isLoading}
                            />
                          )}

                          {needsServiceOrder && (
                            <OsActionDialog
                              marketReference={market.reference || ''}
                              marketId={marketId}
                              handleStartExecution={handleStartExecution}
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
              <ContractStepsList steps={contractSteps} listClassName="mt-2 space-y-1.5" />
            )}
          </AlertDescription>
        </Alert>
      </div>
    </div>
  );
}
