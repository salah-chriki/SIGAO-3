'use client';

import { Button } from '@/components/ui/button';
import { actionDateFloor } from '@/lib/action-date';
import { useReferenceCheck, referenceCheckMessage } from '@/hooks/use-reference-check';
import {
  Check,
  Send,
  CheckSquare,
  ShieldCheck,
  CheckCheck,
  FileSignature,
  CheckCircle2,
  ChevronDown,
  Circle,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Amount } from '@/components/ui/amount';
import { StatusBadge } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils';
import type { Project } from '@/lib/types';
import { PROJECT_STAGES, HISTORY_ACTIONS } from '@/lib/organization';
import { getRoleFullName } from '@/lib/role-labels';
import { VISA_THRESHOLD } from '@/lib/task-inbox';
import { useId, useMemo, useRef, useState } from 'react';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { formatDateTime } from '@/lib/formatDateTime';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { DateField, dateFieldError } from '@/components/ui/date-field';
import { dateRangeHint } from '@/components/ui/decision-dialog';

interface ContractingActionsProps {
  project: Project;
  /** Resolves to false when the signature was not recorded (the dialog then stays open). */
  handleHolderSignature: (actionDate: Date, marketId: string, reference?: string) => unknown;
  handleApproveMarket: (actionDate: Date, marketId: string) => unknown;
  handleVisaMarket: (actionDate: Date, marketId: string) => unknown;
  handleNotifyApproval: (actionDate: Date, marketId: string) => unknown;
  handleConfirmMarketHandover: (actionDate: Date, marketId: string) => unknown;
  handleConfirmFinalGuarantee: (actionDate: Date, marketId: string) => unknown;
  handleStartExecution: (osNotificationDate: Date, osEffectiveDate: Date, marketId: string) => unknown;
  isLoading: boolean;
}

// The service order needs two dates, so it has its own dialog, built like DecisionDialog: typed dates with their
// allowed range, errors on the field, and it stays open (keeping the dates) until the order is saved.
interface OsActionDialogProps {
  marketReference: string;
  marketId: string;
  /** Resolves to false when the order was not recorded: the dialog then stays open. */
  handleStartExecution: (osNotificationDate: Date, osEffectiveDate: Date, marketId: string) => unknown;
  lastActionDate: Date;
  isLoading: boolean;
  /** Filled on the first market that waits for the SM */
  variant: 'default' | 'outline';
}

function OsActionDialog({
  variant,
  marketReference,
  marketId,
  handleStartExecution,
  lastActionDate,
  isLoading,
}: OsActionDialogProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [osNotificationDate, setOsNotificationDate] = useState<Date | undefined>();
  const [osEffectiveDate, setOsEffectiveDate] = useState<Date | undefined>();
  const [errors, setErrors] = useState<{ notification?: string; effective?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const notificationRef = useRef<HTMLInputElement>(null);
  const effectiveRef = useRef<HTMLInputElement>(null);
  const today = new Date();
  const notificationMin = actionDateFloor(lastActionDate);

  const handleDialogOpen = (open: boolean) => {
    if (submitting) return; // not while the order is being saved
    if (open) {
      setOsNotificationDate(new Date());
      setOsEffectiveDate(new Date());
      setErrors({});
    }
    setIsDialogOpen(open);
  };

  const handleConfirm = async () => {
    if (submitting) return;
    const next = {
      notification: dateFieldError(osNotificationDate, {
        min: notificationMin,
        max: today,
        label: 'la date de notification',
      }),
      effective: dateFieldError(osEffectiveDate, { min: osNotificationDate, label: 'la date de commencement' }),
    };
    if (!next.effective && osNotificationDate && osEffectiveDate && osEffectiveDate < osNotificationDate)
      next.effective = 'Le commencement ne peut pas précéder la notification de l’ordre de service.';
    setErrors(next);
    if (next.notification) return notificationRef.current?.focus();
    if (next.effective) return effectiveRef.current?.focus();
    setSubmitting(true);
    try {
      const recorded = await handleStartExecution(osNotificationDate!, osEffectiveDate!, marketId);
      if (recorded !== false) setIsDialogOpen(false);
    } catch {
      // the error was already shown; keep the dialog and its dates for a retry
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isDialogOpen} onOpenChange={handleDialogOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={variant} disabled={isLoading}>
          <CheckCheck aria-hidden="true" />
          Émettre l’ordre de service
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Émettre l’ordre de service du marché {marketReference} ?</DialogTitle>
          <DialogDescription>
            L’ordre de service lance l’exécution du marché. Indiquez sa date de notification et la date de commencement
            des prestations.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="space-y-4"
          aria-busy={submitting || undefined}
          onSubmit={e => {
            e.preventDefault();
            void handleConfirm();
          }}
        >
          <FormField
            id={`os-notification-${marketId}`}
            label="Date de notification de l’ordre de service"
            hint={dateRangeHint(notificationMin, today)}
            required
            error={errors.notification}
          >
            <DateField
              ref={notificationRef}
              value={osNotificationDate}
              min={notificationMin}
              max={today}
              onChange={d => {
                setOsNotificationDate(d);
                setErrors(prev => ({ ...prev, notification: undefined }));
              }}
              readOnly={submitting}
              className="sm:max-w-56"
            />
          </FormField>
          <FormField
            id={`os-effective-${marketId}`}
            label="Date de commencement des prestations"
            hint="Le jour de la notification ou plus tard."
            required
            error={errors.effective}
          >
            <DateField
              ref={effectiveRef}
              value={osEffectiveDate}
              min={osNotificationDate}
              onChange={d => {
                setOsEffectiveDate(d);
                setErrors(prev => ({ ...prev, effective: undefined }));
              }}
              readOnly={submitting}
              className="sm:max-w-56"
            />
          </FormField>
          <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 bg-card px-6 pb-6 pt-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={() => handleDialogOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="success" loading={submitting}>
              Émettre l’ordre de service
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type ContractStep = {
  /** "Signature du titulaire" */
  name: string;
  /** Who does it */
  role: 'SM' | 'ST' | 'SB';
  completed: boolean;
  rejected?: boolean;
  date?: Date | string;
};

const stepLabel = (step: ContractStep) => `${step.name} (${step.role})`;

// The contract's steps in order: done ones with their date, the first open one marked "À faire" so the eye goes
// straight to it, a rejected one in red with the word "Rejeté" (colour is never the only cue)
function ContractStepsList({ steps }: { steps: ContractStep[] }) {
  const next = steps.findIndex(step => !step.completed);
  return (
    <ol className="divide-y rounded-md border text-sm">
      {steps.map((step, index) => (
        <li
          key={step.name}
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
            {stepLabel(step)}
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
          {index === next && !step.rejected && <span className="text-xs font-semibold text-primary-text">À faire</span>}
        </li>
      ))}
    </ol>
  );
}

/** One segment per step: the whole contract at a glance, without opening the list. The count beside it says the same in words. */
function StepsMeter({ steps }: { steps: ContractStep[] }) {
  const next = steps.findIndex(step => !step.completed);
  const done = steps.filter(step => step.completed).length;
  return (
    <div className="flex items-center gap-3">
      <div className="flex min-w-0 flex-1 gap-1" aria-hidden="true">
        {steps.map((step, index) => (
          <span
            key={step.name}
            title={stepLabel(step)}
            className={cn(
              'h-1.5 min-w-0 flex-1 rounded-full',
              step.completed
                ? 'bg-success'
                : step.rejected
                  ? 'bg-destructive'
                  : index === next
                    ? 'bg-primary'
                    : 'bg-input'
            )}
          />
        ))}
      </div>
      <p className="shrink-0 text-sm text-muted-foreground tabular-nums">
        {`${done} étape${done > 1 ? 's' : ''} sur ${steps.length}`}
      </p>
    </div>
  );
}

/** Whose turn it is on a market: the signed-in SM's, another service's, or nobody's (every step done). */
type MarketTurn = 'mine' | 'waiting' | 'done';
const TURN_ORDER: Record<MarketTurn, number> = { mine: 0, waiting: 1, done: 2 };

const lotName = (lotNumber: string) => (/^lot/i.test(lotNumber.trim()) ? lotNumber.trim() : `Lot ${lotNumber}`);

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
  const sectionId = useId();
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
  const severalMarkets = activeMarkets.length > 1;

  // With several markets each card folds its step list (the meter and the next step stay visible); the user's
  // choice per market wins over that default.
  const [stepsOpen, setStepsOpen] = useState<Record<string, boolean>>({});

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  const getActionDate = (action: string, marketId?: string) => {
    const event = project.history
      .filter(h => h.action === action && (!marketId || h.marketId === marketId))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
    return event?.actionDate || event?.timestamp;
  };

  const contractSteps: ContractStep[] = [
    {
      name: 'Signature Technique',
      role: 'ST',
      completed: !!project.contract?.signedByST,
      date: getActionDate(HISTORY_ACTIONS.CONTRACT_SIGNED_ST),
    },
    {
      name: 'Engagement Budgétaire',
      role: 'SB',
      completed: !!project.contract?.budgetApproved,
      rejected: project.contract?.budgetApproved === false,
      date: getActionDate(HISTORY_ACTIONS.BUDGET_APPROVED) || getActionDate('Engagement budgétaire approuvé'),
    },
    {
      name: 'Approbation marché',
      role: 'SM',
      completed: !!project.contract?.marketApproved,
      date: getActionDate(HISTORY_ACTIONS.MARKET_APPROVED_SM),
    },
    {
      name: 'Notification au prestataire',
      role: 'SM',
      completed: !!project.contract?.approvalNotified,
      date: getActionDate(HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER),
    },
    {
      name: 'Remise du marché',
      role: 'SM',
      completed: !!project.contract?.prestataireSigned,
      date: getActionDate(HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED),
    },
    {
      name: 'Dépôt caution définitive',
      role: 'SM',
      completed: !!project.contract?.finalGuaranteeUrl,
      date: getActionDate(HISTORY_ACTIONS.FINAL_GUARANTEE_CONFIRMED),
    },
    {
      name: 'Ordre de Service',
      role: 'SM',
      completed: !!project.contract?.serviceOrderUrl,
      date: getActionDate(HISTORY_ACTIONS.SERVICE_ORDER_ISSUED),
    },
  ];

  // Everything a market's card shows, worked out once so the summary above the cards and the cards agree
  const marketViews = activeMarkets.map((market, index) => {
    const marketLots = market.lots || [];
    const awardedBids = marketLots.map(lot => lot.bids?.find(b => b.id === lot.awardedBidId));
    const awardedCompanies = Array.from(new Set(awardedBids.map(bid => bid?.companyName || 'N/A'))).join(', ');
    const awardedTotal = awardedBids.reduce((sum, bid) => sum + (typeof bid?.amount === 'number' ? bid.amount : 0), 0);
    // From 1 000 000 MAD awarded the SM must put a visa on the market
    const visaRequired = awardedTotal >= VISA_THRESHOLD;
    const marketId = market.id || market.reference || '';
    const contract = market.contract;

    const steps: ContractStep[] = [
      {
        name: 'Signature du titulaire',
        role: 'SM',
        completed: !!contract?.signedByHolder,
        date: getActionDate(HISTORY_ACTIONS.MARKET_SIGNED_HOLDER, market.id),
      },
      {
        name: 'Signature Technique',
        role: 'ST',
        completed: !!contract?.signedByST,
        date: getActionDate(HISTORY_ACTIONS.CONTRACT_SIGNED_ST, market.id),
      },
      {
        name: 'Approbation marché',
        role: 'SM',
        completed: !!contract?.marketApproved,
        date: getActionDate(HISTORY_ACTIONS.MARKET_APPROVED_SM, market.id),
      },
      {
        name: 'Engagement Budgétaire',
        role: 'SB',
        completed: !!contract?.budgetApproved,
        rejected: contract?.budgetApproved === false && !!contract?.budgetRejectionReason,
        date:
          getActionDate(HISTORY_ACTIONS.BUDGET_APPROVED, market.id) ||
          getActionDate('Engagement budgétaire approuvé', market.id),
      },
      ...(visaRequired
        ? [
            {
              name: 'Visa marché',
              role: 'SM' as const,
              completed: !!contract?.marketVisa,
              date: getActionDate(HISTORY_ACTIONS.MARKET_VISA_SM, market.id),
            },
          ]
        : []),
      {
        name: 'Notification au prestataire',
        role: 'SM',
        completed: !!contract?.approvalNotified,
        date: getActionDate(HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER, market.id),
      },
      {
        name: 'Remise du marché',
        role: 'SM',
        completed: !!contract?.prestataireSigned,
        date: getActionDate(HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED, market.id),
      },
      {
        name: 'Dépôt caution définitive',
        role: 'SM',
        completed: !!contract?.finalGuaranteeUrl,
        date: getActionDate(HISTORY_ACTIONS.FINAL_GUARANTEE_CONFIRMED, market.id),
      },
      {
        name: 'Ordre de Service',
        role: 'SM',
        completed: !!contract?.serviceOrderUrl,
        date: getActionDate(HISTORY_ACTIONS.SERVICE_ORDER_ISSUED, market.id),
      },
    ];

    // Which action is next for this market
    const needsHolderSignature = !contract?.signedByHolder;
    const needsApproval = !!(contract?.signedByHolder && contract?.signedByST && !contract?.marketApproved);
    const needsVisa = !!(visaRequired && contract?.budgetApproved && !contract?.marketVisa);
    const needsNotification =
      !contract?.approvalNotified &&
      !!((visaRequired && contract?.marketVisa) || (!visaRequired && contract?.budgetApproved));
    const needsHandover = !!(contract?.approvalNotified && !contract?.prestataireSigned);
    const needsGuarantee = !!(contract?.prestataireSigned && !contract?.finalGuaranteeUrl);
    const needsServiceOrder = !!(contract?.finalGuaranteeUrl && !contract?.serviceOrderUrl);
    const hasAction =
      needsHolderSignature ||
      needsApproval ||
      needsVisa ||
      needsNotification ||
      needsHandover ||
      needsGuarantee ||
      needsServiceOrder;

    const nextStep = steps.find(step => !step.completed);
    const turn: MarketTurn = hasAction ? 'mine' : nextStep ? 'waiting' : 'done';
    const lastDone = [...steps].reverse().find(step => step.completed);

    return {
      market,
      index,
      marketId,
      // A market has no reference until the holder's signature is recorded: its position names it meanwhile
      name: market.reference ? `Marché ${market.reference}` : `Marché ${index + 1}`,
      awardedCompanies,
      awardedTotal,
      lotsText: marketLots.map(lot => lotName(lot.lotNumber ?? '')).join(', '),
      steps,
      nextStep,
      lastDone,
      turn,
      budgetRejection:
        contract?.budgetApproved === false && contract?.budgetRejectionReason
          ? contract.budgetRejectionReason
          : undefined,
      needsHolderSignature,
      needsApproval,
      needsVisa,
      needsNotification,
      needsHandover,
      needsGuarantee,
      needsServiceOrder,
    };
  });

  // The markets waiting for the SM come first, then those waiting for another service, then the finished ones
  const orderedViews = [...marketViews].sort((a, b) => TURN_ORDER[a.turn] - TURN_ORDER[b.turn] || a.index - b.index);
  const nextView = orderedViews.find(view => view.turn === 'mine');
  const count = (turn: MarketTurn) => marketViews.filter(view => view.turn === turn).length;
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

  return (
    <div className="space-y-4">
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

      <section aria-labelledby={`${sectionId}-title`} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 id={`${sectionId}-title`} className="text-base font-semibold">
            Suivi de la contractualisation
          </h3>
          {/* Several markets: say first how many wait for the SM, before any card is read */}
          {severalMarkets && (
            <ul className="flex flex-wrap items-center gap-2" aria-label={`${activeMarkets.length} marchés`}>
              {count('mine') > 0 && (
                <li>
                  <StatusBadge tone="info" icon={UserCheck}>
                    {plural(count('mine'), 'marché à traiter', 'marchés à traiter')}
                  </StatusBadge>
                </li>
              )}
              {count('waiting') > 0 && (
                <li>
                  <StatusBadge tone="pending">{`${count('waiting')} en attente d’un autre service`}</StatusBadge>
                </li>
              )}
              {count('done') > 0 && (
                <li>
                  <StatusBadge tone="success">{plural(count('done'), 'terminé', 'terminés')}</StatusBadge>
                </li>
              )}
            </ul>
          )}
        </div>
        {activeMarkets.length > 0 ? (
          <ul className="space-y-3">
            {orderedViews.map(view => {
              const { market, marketId, steps, nextStep, turn } = view;
              const key = market.id || market.reference || String(view.index);
              const open = stepsOpen[key] ?? !severalMarkets;
              const stepsId = `${sectionId}-steps-${view.index}`;
              // one filled button on the page: the first market waiting for the SM
              const variant = view === nextView ? 'default' : 'outline';
              const triggerIcon = { 'aria-hidden': true } as const;

              return (
                <li key={key} className="rounded-md border">
                  <div className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0">
                        <h4 className="font-semibold">{view.name}</h4>
                        <p className="text-sm text-muted-foreground">
                          {view.awardedCompanies}
                          {view.lotsText && <> · {view.lotsText}</>}
                          {view.awardedTotal > 0 && (
                            <>
                              {' · '}
                              <Amount value={view.awardedTotal} />
                            </>
                          )}
                        </p>
                      </div>
                      {turn === 'mine' ? (
                        <StatusBadge tone="info" icon={UserCheck}>
                          À vous
                        </StatusBadge>
                      ) : turn === 'waiting' && nextStep ? (
                        <StatusBadge tone="pending">En attente : {getRoleFullName(nextStep.role)}</StatusBadge>
                      ) : (
                        <StatusBadge tone="success">Terminé</StatusBadge>
                      )}
                    </div>

                    <StepsMeter steps={steps} />

                    {view.budgetRejection && (
                      <p className="rounded-md border border-destructive-border bg-destructive-subtle px-3 py-2 text-sm text-destructive">
                        <span className="font-semibold">Engagement budgétaire rejeté par le Service budget : </span>
                        {view.budgetRejection}
                      </p>
                    )}

                    {/* The next step and its button on one line: what to do on this market, without reading the list */}
                    <div
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md px-3 py-2',
                        turn === 'mine' ? 'bg-primary-subtle' : 'bg-muted'
                      )}
                    >
                      <div className="min-w-0 text-sm">
                        {nextStep ? (
                          <>
                            <p>
                              <span className="text-muted-foreground">Prochaine étape : </span>
                              <span className="font-medium">{nextStep.name}</span>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {turn === 'waiting'
                                ? `À faire par le ${getRoleFullName(nextStep.role)} : rien n’est attendu de vous sur ce marché pour l’instant.`
                                : view.lastDone
                                  ? `Dernière étape faite : ${view.lastDone.name}${
                                      view.lastDone.date
                                        ? `, le ${formatDateTime(view.lastDone.date, 'd MMMM yyyy')}`
                                        : ''
                                    }`
                                  : 'Première étape du marché.'}
                            </p>
                          </>
                        ) : (
                          <p>Toutes les étapes de la contractualisation sont faites.</p>
                        )}
                      </div>

                      {turn === 'mine' && (
                        <div className="flex flex-wrap gap-2">
                          {view.needsHolderSignature && (
                            // The decision dialog every action uses: typed date, the reference checked on the field,
                            // and the dialog stays open (with the reference) until the signature is saved. It used to
                            // close on click, before the save, and lose the reference when the server refused it.
                            <ActionDialogWithDate
                              triggerButton={
                                <Button
                                  size="sm"
                                  variant={variant}
                                  disabled={isLoading}
                                  onClick={() => {
                                    setHolderSignatureMarketId(marketId);
                                    setHolderSignatureReference('');
                                    setReferenceError(undefined);
                                  }}
                                >
                                  <FileSignature {...triggerIcon} />
                                  Enregistrer la signature du titulaire
                                </Button>
                              }
                              title="Enregistrer la signature du titulaire ?"
                              description={`La signature du titulaire (${view.awardedCompanies}) sera enregistrée et la référence ci-dessous attribuée au marché.`}
                              confirmButtonText="Enregistrer la signature"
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

                          {view.needsApproval && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" variant={variant} disabled={isLoading}>
                                  <Check {...triggerIcon} />
                                  Approuver le marché
                                </Button>
                              }
                              title={`Approuver le marché ${market.reference ?? ''} ?`}
                              description="Le marché, signé par le titulaire et le Service Technique, sera approuvé puis soumis à l’approbation budgétaire."
                              onConfirm={date => handleApproveMarket(date, marketId)}
                              lastActionDate={lastActionDate}
                              confirmButtonText="Approuver le marché"
                            />
                          )}

                          {view.needsVisa && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" variant={variant} disabled={isLoading}>
                                  <CheckSquare {...triggerIcon} />
                                  Viser le marché
                                </Button>
                              }
                              title={`Viser le marché ${market.reference ?? ''} ?`}
                              description="Le visa du marché sera enregistré ; l’approbation pourra ensuite être notifiée au titulaire."
                              onConfirm={date => handleVisaMarket(date, marketId)}
                              lastActionDate={lastActionDate}
                              confirmButtonText="Viser le marché"
                            />
                          )}

                          {view.needsNotification && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" variant={variant} disabled={isLoading}>
                                  <Send {...triggerIcon} />
                                  Notifier l’approbation
                                </Button>
                              }
                              title={`Notifier l’approbation du marché ${market.reference ?? ''} ?`}
                              description="La notification de l’approbation au titulaire sera enregistrée à cette date."
                              onConfirm={date => handleNotifyApproval(date, marketId)}
                              lastActionDate={lastActionDate}
                              confirmButtonText="Notifier l’approbation"
                            />
                          )}

                          {view.needsHandover && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" variant={variant} disabled={isLoading}>
                                  <FileSignature {...triggerIcon} />
                                  Confirmer la remise du marché
                                </Button>
                              }
                              title={`Confirmer la remise du marché ${market.reference ?? ''} ?`}
                              description="Vous confirmez que le marché a été remis au prestataire, qui l’a signé."
                              onConfirm={date => handleConfirmMarketHandover(date, marketId)}
                              lastActionDate={lastActionDate}
                              confirmButtonText="Confirmer la remise"
                            />
                          )}

                          {view.needsGuarantee && (
                            <ActionDialogWithDate
                              triggerButton={
                                <Button size="sm" variant={variant} disabled={isLoading}>
                                  <ShieldCheck {...triggerIcon} />
                                  Confirmer le dépôt de la caution
                                </Button>
                              }
                              title={`Confirmer le dépôt de la caution définitive du marché ${market.reference ?? ''} ?`}
                              description="Le dépôt de la caution définitive par le titulaire sera enregistré à cette date."
                              onConfirm={date => handleConfirmFinalGuarantee(date, marketId)}
                              lastActionDate={lastActionDate}
                              confirmButtonText="Confirmer le dépôt"
                            />
                          )}

                          {view.needsServiceOrder && (
                            <OsActionDialog
                              variant={variant}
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
                  </div>

                  {/* The full step list, folded when there are several markets so the page stays short */}
                  <div className="border-t">
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-b-md px-4 py-2 text-left text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      aria-expanded={open}
                      aria-controls={stepsId}
                      onClick={() => setStepsOpen(prev => ({ ...prev, [key]: !open }))}
                    >
                      <ChevronDown
                        className={cn('h-4 w-4 shrink-0 transition-transform', !open && '-rotate-90')}
                        aria-hidden="true"
                      />
                      <span>
                        Détail des {steps.length} étapes
                        <span className="sr-only"> : {view.name}</span>
                      </span>
                    </button>
                    <div id={stepsId} hidden={!open} className="px-4 pb-4 pt-1">
                      <ContractStepsList steps={steps} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <ContractStepsList steps={contractSteps} />
        )}
      </section>
    </div>
  );
}
