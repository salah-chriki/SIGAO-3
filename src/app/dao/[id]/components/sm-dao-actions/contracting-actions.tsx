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
  CheckCircle2,
  Circle,
  XCircle,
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
import { FormField } from '@/components/ui/form-field';
interface ContractingActionsProps {
  project: Project;
  /** Resolves to false when the signature was not recorded (the dialog then stays open). */
  handleHolderSignature: (actionDate: Date, marketId: string, reference?: string) => unknown;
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
  const [holderSignatureMarketId, setHolderSignatureMarketId] = useState<string | null>(null);
  const [holderSignatureReference, setHolderSignatureReference] = useState('');
  const [referenceError, setReferenceError] = useState<string>();
  const marketReferenceCheck = useReferenceCheck(
    'market',
    holderSignatureReference,
    holderSignatureMarketId ?? undefined
  );
  const marketReferenceMessage = referenceCheckMessage(marketReferenceCheck, 'market');

  /** The reference is checked first (required, free); false keeps the dialog open with what was typed. */
  const confirmHolderSignature = async (date: Date, marketId: string) => {
    const reference = holderSignatureReference.trim();
    if (!reference) {
      setReferenceError('Saisissez la référence du marché.');
      document.getElementById('market-reference')?.focus();
      return false;
    }
    if (marketReferenceCheck.status === 'taken') {
      setReferenceError(marketReferenceMessage ?? 'Cette référence est déjà utilisée.');
      document.getElementById('market-reference')?.focus();
      return false;
    }
    if (marketReferenceCheck.status === 'checking') {
      setReferenceError('Vérification de la référence en cours, réessayez dans un instant.');
      return false;
    }
    setReferenceError(undefined);
    const signed = await handleHolderSignature(date, marketId, reference);
    if (signed !== false) setHolderSignatureReference('');
    return signed;
  };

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

  // The contract's steps in order: done ones with their date, the first open one marked "À faire" so the eye goes
  // straight to it, a rejected one in red with the word "Rejeté" (colour is never the only cue)
  const ContractStepsList = ({
    steps,
  }: {
    steps: { label: string; completed: boolean; rejected?: boolean; date?: Date | string }[];
  }) => {
    const next = steps.findIndex(step => !step.completed);
    return (
      <ol className="divide-y rounded-md border text-sm">
        {steps.map((step, index) => (
          <li
            key={step.label}
            className={cn(
              'flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2',
              index === next && !step.rejected && 'bg-primary-subtle',
              step.rejected && 'bg-destructive-subtle'
            )}
          >
            {step.completed ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            ) : step.rejected ? (
              <XCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            ) : (
              <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <span
              className={cn(
                'min-w-0 flex-1',
                step.completed ? 'text-foreground' : 'text-muted-foreground',
                index === next && 'font-medium text-foreground'
              )}
            >
              {step.label}
              {(step.completed || index !== next) && !step.rejected && (
                <span className="sr-only">{step.completed ? ' : fait' : ' : à venir'}</span>
              )}
            </span>
            {step.rejected && <span className="text-xs font-semibold text-destructive">Rejeté</span>}
            {step.completed && step.date && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatDateTime(step.date, 'd MMMM yyyy')}
              </span>
            )}
            {index === next && !step.rejected && (
              <span className="text-xs font-semibold text-primary-text">À faire</span>
            )}
          </li>
        ))}
      </ol>
    );
  };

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
      label: 'Approbation marché (SM)',
      completed: !!project.contract?.marketApproved,
      date: getActionDate(HISTORY_ACTIONS.MARKET_APPROVED_SM),
    },
    {
      label: 'Notification au prestataire (SM)',
      completed: !!project.contract?.approvalNotified,
      date: getActionDate(HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER),
    },
    {
      label: 'Remise du marché (SM)',
      completed: !!project.contract?.prestataireSigned,
      date: getActionDate(HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED),
    },
    {
      label: 'Dépôt caution définitive (SM)',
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
        <Alert variant="default" className="border-l-4 border-l-info">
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

      {/* <h4 className="font-semibold">Workflow de contractualisation</h4> */}
      <section aria-labelledby="contracting-followup" className="space-y-3">
        <h3 id="contracting-followup" className="text-base font-semibold">
          Suivi de la contractualisation
        </h3>
        <div>
          {activeMarkets.length > 0 ? (
            <div className="space-y-4">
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
                    label: 'Signature du titulaire (SM)',
                    completed: !!market.contract?.signedByHolder,
                    date: getActionDate(HISTORY_ACTIONS.MARKET_SIGNED_HOLDER, market.id),
                  },
                  {
                    label: 'Signature Technique (ST)',
                    completed: !!market.contract?.signedByST,
                    date: getActionDate(HISTORY_ACTIONS.CONTRACT_SIGNED_ST, market.id),
                  },
                  {
                    label: 'Approbation marché (SM)',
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
                        label: 'Visa marché (SM)',
                        completed: !!market.contract?.marketVisa,
                        date: getActionDate(HISTORY_ACTIONS.MARKET_VISA_SM, market.id),
                      }
                    : null,
                  {
                    label: 'Notification au prestataire (SM)',
                    completed: !!market.contract?.approvalNotified,
                    date: getActionDate(HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER, market.id),
                  },
                  {
                    label: 'Remise du marché (SM)',
                    completed: !!market.contract?.prestataireSigned,
                    date: getActionDate(HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED, market.id),
                  },
                  {
                    label: 'Dépôt caution définitive (SM)',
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
                  <div key={market.id || market.reference} className="space-y-3 rounded-lg border p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <div className="min-w-0">
                        <p className="font-semibold">Marché {market.reference}</p>
                        <p className="text-sm text-muted-foreground">{awardedCompanies}</p>
                      </div>
                      <p className="text-sm text-muted-foreground tabular-nums">
                        {marketSteps.filter(step => step.completed).length} étape
                        {marketSteps.filter(step => step.completed).length > 1 ? 's' : ''} sur {marketSteps.length}
                      </p>
                    </div>
                    <ContractStepsList steps={marketSteps} />
                    {hasAction && (
                      <div className="flex flex-wrap gap-2 border-t pt-3">
                        {needsHolderSignature && (
                          // The decision dialog every action uses: typed date, the reference checked on the field,
                          // and the dialog stays open (with the reference) until the signature is saved. It used to
                          // close on click, before the save, and lose the reference when the server refused it.
                          <ActionDialogWithDate
                            triggerButton={
                              <Button
                                size="sm"
                                loading={isLoading}
                                onClick={() => {
                                  setHolderSignatureMarketId(marketId);
                                  setHolderSignatureReference('');
                                  setReferenceError(undefined);
                                }}
                              >
                                <FileSignature className="mr-1 h-3 w-3" aria-hidden="true" />
                                Signer par le titulaire
                              </Button>
                            }
                            title={`Signature du titulaire ${market.reference ?? ''}`.trim()}
                            description="Vous êtes sur le point de valider la signature du titulaire et d’assigner la référence du marché."
                            confirmButtonText="Confirmer la signature"
                            lastActionDate={lastActionDate}
                            onConfirm={date => confirmHolderSignature(date, marketId)}
                          >
                            <FormField
                              id="market-reference"
                              label="Référence du marché"
                              hint={marketReferenceMessage ?? 'Obligatoire et unique.'}
                              required
                              error={referenceError}
                            >
                              <Input
                                placeholder="Ex. : 12/2025"
                                value={holderSignatureReference}
                                onChange={e => {
                                  setHolderSignatureReference(e.target.value);
                                  setReferenceError(undefined);
                                }}
                                maxLength={450}
                                aria-invalid={marketReferenceCheck.status === 'taken'}
                              />
                            </FormField>
                          </ActionDialogWithDate>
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
                            description="Vous êtes sur le point d’approuver ce marché."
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
                            description="Vous êtes sur le point d’appliquer un visa."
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
                                Notifier l’Approbation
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
            <ContractStepsList steps={contractSteps} />
          )}
        </div>
      </section>
    </div>
  );
}
