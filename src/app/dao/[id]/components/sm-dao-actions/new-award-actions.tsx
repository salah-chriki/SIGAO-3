'use client';
import { Button } from '@/components/ui/button';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { actionDateFloor } from '@/lib/action-date';
import { DecisionDialog } from '@/components/ui/decision-dialog';
import { FormField, FormFieldset } from '@/components/ui/form-field';
import { DateField, dateFieldError } from '@/components/ui/date-field';
import { categorizeError } from '@/lib/error-handling';
import { amountToFormText } from '@/lib/dao-form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { EMPTY_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { type Project, type Lot, type Bid, type Market, PROJECT_STAGES } from '@/lib/types';
import { AlertTriangle, Trophy, FileSignature, OctagonX, XCircle, Eye, Pencil } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { toApiDate, formatDateTime, parseApiDate } from '@/lib/formatDateTime';
import { Separator } from '@/components/ui/separator';
import { useProjectStore } from '@/stores/project-store';
import { toast } from '@/hooks/use-toast';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { awardDetails, judgementDetails } from '@/lib/award-history';
import { useAuthStore } from '@/stores/auth-store';
import { amountError, formatAmount, formatMAD, parseAmount } from '@/lib/format-amount';

interface NewAwardActionsProps {
  project: Project;
}

/** "90 jours", "12 Mois", "1 an" → its number and the form's unit (case and plural ignored) */
function parseTimeframe(text?: string): { value: string; unit?: 'Jours' | 'Mois' | 'Années' } {
  const match = /^\s*(\d+(?:[.,]\d+)?)\s*(\S*)/.exec(text ?? '');
  if (!match) return { value: '' };
  const word = match[2].toLowerCase();
  const unit = word.startsWith('jour')
    ? 'Jours'
    : word.startsWith('mois')
      ? 'Mois'
      : word.startsWith('an') || word.startsWith('année')
        ? 'Années'
        : undefined;
  return { value: match[1], unit };
}

/** Gap from which the amount is flagged against the lot's estimate (a typo such as an extra zero stands out) */
const AMOUNT_GAP_WARNING = 0.2;

/**
 * The amount as it will be recorded ("1 250 000,00 MAD") and its gap to the lot's estimate, under the field: an
 * extra or missing zero is visible before saving.
 */
function AmountCheck({ id, amount, estimate }: { id: string; amount: string; estimate?: number }) {
  const value = parseAmount(amount);
  if (!amount || Number.isNaN(value)) return <p id={id} className="sr-only" />;
  const gap = estimate && estimate > 0 ? (value - estimate) / estimate : undefined;
  const far = gap !== undefined && Math.abs(gap) >= AMOUNT_GAP_WARNING;
  // rounded away from zero (-7.5 % shows as -8 %), with an explicit sign
  const percent =
    gap !== undefined ? `${gap > 0 ? '+' : gap < 0 ? '-' : ''}${Math.round(Math.abs(gap) * 100)} %` : undefined;
  return (
    <p id={id} role="status" className={cn('text-xs', far ? 'font-medium text-warning-text' : 'text-muted-foreground')}>
      {formatMAD(value)}
      {percent && ` · ${percent} par rapport à l’estimation du lot (${formatMAD(estimate)})`}
    </p>
  );
}

export function NewAwardActions({ project }: NewAwardActionsProps) {
  const { user } = useAuthStore();
  const { updateProject } = useProjectStore(state => ({ updateProject: state.updateProject }));

  const lots = project.dao?.lots ?? [];

  const [actionDate, setActionDate] = useState<Date | undefined>();
  const [selectedLot, setSelectedLot] = useState<Lot | null>(null);
  const [isAwardDialogOpen, setIsAwardDialogOpen] = useState(false);
  const [isViewMode, setIsViewMode] = useState(false);
  // The awarded bid being corrected (still possible until "Passer à la contractualisation")
  const [editingBid, setEditingBid] = useState<Bid | null>(null);
  const [isLotInfructueuxDialogOpen, setIsLotInfructueuxDialogOpen] = useState(false);
  const [lotToMarkUnsuccessful, setLotToMarkUnsuccessful] = useState<Lot | null>(null);
  const [isContractualizationDialogOpen, setIsContractualizationDialogOpen] = useState(false);

  // Form state for adding attributaire
  const [companyName, setCompanyName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [bidAmount, setBidAmount] = useState('');
  const [timeframeValue, setTimeframeValue] = useState('');
  const [timeframeUnit, setTimeframeUnit] = useState<'Jours' | 'Mois' | 'Années'>('Mois');
  const [observations, setObservations] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedBidFromSuggestion, setSelectedBidFromSuggestion] = useState<Bid | null>(null);

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  // One market per awardee (taxId), as handlePassToContractualization groups them
  const contractualizationMarketCount = new Set(
    lots.flatMap(lot => {
      const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
      return bid ? [bid.taxId] : [];
    })
  ).size;

  const openContractualizationDialog = (open: boolean) => {
    setIsContractualizationDialogOpen(open);
    if (open) {
      const today = new Date();
      const defaultDate = today;
      setActionDate(defaultDate);
    } else {
      setActionDate(undefined);
    }
  };

  const resetForm = () => {
    setCompanyName('');
    setTaxId('');
    setBidAmount('');
    setTimeframeValue('');
    setTimeframeUnit('Mois');
    setObservations('');
    setSelectedBidFromSuggestion(null);
  };

  const selectBidSuggestion = (bid: Bid) => {
    setSelectedBidFromSuggestion(bid);
    setCompanyName(bid.companyName);
    setTaxId(bid.taxId);
  };

  const clearBidSuggestion = () => {
    resetForm();
  };

  const handleAwardDialogOpen = (open: boolean, lot?: Lot, mode: 'add' | 'view' | 'edit' = 'add') => {
    if (!open && isSubmitting) return; // not closed (and emptied) while the save is running
    setIsAwardDialogOpen(open);
    setShowAwardErrors(false);
    setIsViewMode(open && mode === 'view');
    if (open) {
      setSelectedLot(lot || null);
      const awarded = lot?.bids?.find(bid => bid.id === lot.awardedBidId) ?? null;
      if (mode === 'edit' && awarded) {
        // Correct the award as recorded: the form starts from it
        setEditingBid(awarded);
        setCompanyName(awarded.companyName);
        setTaxId(awarded.taxId);
        setBidAmount(amountToFormText(awarded.amount));
        const parsed = parseTimeframe(awarded.executionTimeframe);
        setTimeframeValue(parsed.value);
        if (parsed.unit) setTimeframeUnit(parsed.unit);
        setObservations(awarded.observations ?? '');
        setActionDate(parseApiDate(awarded.submissionDate) ?? new Date());
      } else {
        setEditingBid(null);
        setActionDate(new Date());
      }
    } else {
      setSelectedLot(null);
      setActionDate(undefined);
      resetForm();
      setIsViewMode(false);
      setEditingBid(null);
    }
  };

  // The delay as entered, or, when correcting and the delay wasn't touched, exactly as it was recorded ("90 jours")
  const timeframeText = () => {
    if (editingBid) {
      const recorded = parseTimeframe(editingBid.executionTimeframe);
      if (recorded.value === timeframeValue && (recorded.unit ?? timeframeUnit) === timeframeUnit)
        return editingBid.executionTimeframe;
    }
    // "012" is saved as "12 Mois"
    return `${Number(timeframeValue)} ${timeframeUnit}`;
  };

  const handleSubmitAwardedBid = async () => {
    if (!selectedLot?.id || isSubmitting) return;
    if (Object.keys(awardErrors).length > 0 || !actionDate) {
      // errors on the fields, focus on the first (the button used to stay grey without saying why)
      setShowAwardErrors(true);
      const first = Object.keys(awardErrors)[0];
      requestAnimationFrame(() => document.getElementById(first)?.focus());
      return;
    }

    setIsSubmitting(true);
    try {
      const newBid: Omit<Bid, 'id'> = {
        companyName: companyName.trim(),
        taxId,
        // "1 250 000,50" typed the French way (parseFloat read it as 1)
        amount: parseAmount(bidAmount),
        executionTimeframe: timeframeText(),
        submissionDate: toApiDate(actionDate),
        observations: observations.trim(),
      };
      if (editingBid) await handleUpdateAward({ ...editingBid, ...newBid, id: editingBid.id }, editingBid, selectedLot);
      else await handleConfirmAward(newBid, selectedLot, actionDate);
      handleAwardDialogOpen(false);
    } catch (error) {
      // the dialog stays open with what was typed; the API's reason, in French
      toast({
        variant: 'destructive',
        title: 'Échec de l’enregistrement',
        description: categorizeError(error).userMessage,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // The Moroccan ICE (Identifiant Commun de l'Entreprise) is exactly 15 digits.
  const isIceValid = /^\d{15}$/.test(taxId);
  // Correcting an award: the ICE as recorded is kept even if older data doesn't meet the rule; a new one must.
  // A suggested bidder brings its ICE from existing data (the field is read-only): no format rule either.
  const keepsRecordedIce = (!!editingBid && taxId === editingBid.taxId) || !!selectedBidFromSuggestion;

  // The award date: not in the future, and for a new award not before the dossier's last action (as the server
  // requires). A correction keeps the award's own date, which may be older.
  const today = new Date();
  const awardDateMin = editingBid ? undefined : actionDateFloor(lastActionDate);

  const [showAwardErrors, setShowAwardErrors] = useState(false);
  const awardErrors: Record<string, string> = {};
  if (!companyName.trim()) awardErrors['company-name'] = 'Saisissez le nom de l’entreprise.';
  if (!taxId) awardErrors['tax-id'] = 'Saisissez l’ICE de l’entreprise.';
  else if (!keepsRecordedIce && !isIceValid)
    awardErrors['tax-id'] =
      `L’ICE doit contenir exactement 15 chiffres (${taxId.length} saisi${taxId.length > 1 ? 's' : ''}).`;
  const amountProblem = amountError(bidAmount, { label: 'le montant de l’offre' });
  if (amountProblem) awardErrors['bid-amount'] = amountProblem;
  if (!timeframeValue.trim()) awardErrors['execution-timeframe'] = 'Saisissez le délai d’exécution.';
  else if (!/^\d+$/.test(timeframeValue.trim()) || Number(timeframeValue) <= 0)
    awardErrors['execution-timeframe'] = 'Le délai d’exécution est un nombre entier supérieur à 0.';
  const dateProblem = dateFieldError(actionDate, { label: 'la date d’attribution', min: awardDateMin, max: today });
  if (dateProblem) awardErrors['award-date'] = dateProblem;
  const visibleAwardErrors = showAwardErrors ? awardErrors : {};

  const openLotInfructueuxDialog = (open: boolean, lot?: Lot) => {
    setIsLotInfructueuxDialogOpen(open);
    if (open && lot) {
      setLotToMarkUnsuccessful(lot);
      const today = new Date();
      const defaultDate = today;
      setActionDate(defaultDate);
    } else {
      setLotToMarkUnsuccessful(null);
      setActionDate(undefined);
    }
  };

  /** Records the lot as unsuccessful; false (the dialog stays open) when the server refused it. */
  const handleMarkLotUnsuccessful = async (actionDate: Date): Promise<boolean> => {
    if (!lotToMarkUnsuccessful?.id) return false;

    setIsSubmitting(true);
    try {
      // Create a market with CLOSED status for this lot
      const newMarket: Market = {
        stage: PROJECT_STAGES.CLOSED,
        lots: [lotToMarkUnsuccessful],
      };

      const existingMarkets = project.markets || [];

      const updatedProject: Project = {
        ...project,
        markets: [...existingMarkets, newMarket],
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user?.id ?? '',
            action: HISTORY_ACTIONS.LOT_UNSUCCESSFUL,
            details: `Le lot n°${lotToMarkUnsuccessful.lotNumber} (${lotToMarkUnsuccessful.title}) a été déclaré infructueux.`,
            stage: project.stage,
          },
        ],
      };

      await updateProject(updatedProject);

      toast({
        variant: 'destructive',
        title: 'Lot infructueux',
        description: `Le lot n°${lotToMarkUnsuccessful.lotNumber} a été marqué comme infructueux.`,
      });

      setIsLotInfructueuxDialogOpen(false);
      setLotToMarkUnsuccessful(null);
      return true;
    } catch (error) {
      // used to be an unhandled rejection: no message at all
      toast({
        variant: 'destructive',
        title: 'Échec de l’enregistrement',
        description: categorizeError(error).userMessage,
      });
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  if (lots.length === 0) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Aucun lot disponible</AlertTitle>
        <AlertDescription>Ajoutez d’abord des lots au DAO pour pouvoir attribuer le marché.</AlertDescription>
      </Alert>
    );
  }

  const handleDeclareUnsuccessful = async (actionDate: Date): Promise<boolean> => {
    const updatedProject: Project = {
      ...project,
      dao: { ...project.dao, stage: PROJECT_STAGES.CLOSED },
      history: [
        {
          timestamp: new Date(),
          actionDate: toApiDate(actionDate),
          userId: user?.id ?? '',
          action: HISTORY_ACTIONS.TENDER_UNSUCCESSFUL,
          stage: PROJECT_STAGES.CLOSED,
        },
      ],
    };
    try {
      await updateProject(updatedProject);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Échec de l’enregistrement',
        description: error instanceof Error ? error.message : 'L’appel d’offres n’a pas pu être déclaré infructueux.',
      });
      return false;
    }

    toast({
      variant: 'destructive',
      title: 'Déclaré infructueux',
      description: 'L’appel d’offres a été déclaré infructueux et le dossier est clôturé.',
    });
    return true;
  };

  const handleConfirmAward = async (newBid: Bid, lot: Lot, actionDate: Date) => {
    // Find the lot to update
    const updatedLots = project.dao.lots.map(l => {
      if (l.id === lot.id) {
        return {
          ...l,
          bids: [...(l.bids || []), newBid],
        };
      }
      return l;
    });
    const updatedProject: Project = {
      ...project,
      dao: {
        ...project.dao,
        lots: updatedLots,
        stage: PROJECT_STAGES.AWARDING,
      },
      history: [
        {
          timestamp: new Date(),
          actionDate: toApiDate(actionDate),
          userId: user?.id ?? '',
          action: HISTORY_ACTIONS.LOT_AWARDED,
          details: awardDetails(lot, newBid),
          stage: PROJECT_STAGES.AWARDING,
        },
      ],
    };

    await updateProject(updatedProject);

    toast({ title: 'L’ajout de l’attribution', description: 'L’attribution ajoutée avec succès' });
  };

  /** Corrects an awarded bid in place (same bid id, so the server updates it) and records what changed. */
  const handleUpdateAward = async (bid: Bid, before: Bid, lot: Lot) => {
    const updatedLots = project.dao.lots.map(l =>
      l.id === lot.id ? { ...l, bids: (l.bids || []).map(b => (b.id === bid.id ? bid : b)) } : l
    );
    const changes = [
      before.companyName !== bid.companyName && `entreprise ${before.companyName} → ${bid.companyName}`,
      before.taxId !== bid.taxId && `ICE ${before.taxId} → ${bid.taxId}`,
      before.amount !== bid.amount && `montant ${formatMAD(before.amount)} → ${formatMAD(bid.amount)}`,
      before.executionTimeframe !== bid.executionTimeframe &&
        `délai ${before.executionTimeframe} → ${bid.executionTimeframe}`,
      (before.submissionDate ? toApiDate(before.submissionDate) : undefined) !== bid.submissionDate &&
        'date d’attribution',
      (before.observations ?? '') !== (bid.observations ?? '') && 'observations',
    ].filter(Boolean);
    const updatedProject: Project = {
      ...project,
      dao: { ...project.dao, lots: updatedLots, stage: PROJECT_STAGES.AWARDING },
      history: [
        {
          timestamp: new Date(),
          // the correction is dated today: the award keeps its own date in the bid
          actionDate: toApiDate(new Date()),
          userId: user?.id ?? '',
          action: HISTORY_ACTIONS.LOT_AWARD_UPDATED,
          details: `Attribution du lot ${lot.lotNumber} corrigée${changes.length ? ` : ${changes.join(', ')}` : ''}.`,
          stage: PROJECT_STAGES.AWARDING,
        },
      ],
    };
    await updateProject(updatedProject);
    toast({ title: 'Attribution corrigée', description: `Lot ${lot.lotNumber} : ${bid.companyName}.` });
  };

  const handlePassToContractualization = async (contractDate: Date): Promise<boolean> => {
    const actionDate = contractDate;
    setIsSubmitting(true);
    try {
      // Group lots by taxId of their awarded bid
      const lotsByTaxId = lots.reduce(
        (acc, lot) => {
          const awardedBid = lot.bids?.find(bid => bid.id === lot.awardedBidId);
          if (awardedBid) {
            const key = awardedBid.taxId;
            if (!acc[key]) {
              acc[key] = [];
            }
            acc[key].push(lot);
          }
          return acc;
        },
        {} as Record<string, Lot[]>
      );

      // Create markets for each group
      const newMarkets: Market[] = Object.values(lotsByTaxId).map(groupedLots => ({
        stage: PROJECT_STAGES.CONTRACTING,
        lots: groupedLots,
      }));

      const updatedProject: Project = {
        ...project,
        dao: {
          ...project.dao,
          stage: PROJECT_STAGES.CONTRACTING,
        },
        markets: [...(project.markets || []), ...newMarkets],
        history: [
          {
            timestamp: new Date(),
            actionDate: toApiDate(actionDate),
            userId: user?.id ?? '',
            action: HISTORY_ACTIONS.DEFINITIVE_JUDGEMENT,
            details: judgementDetails(
              lots.map(lot => ({
                lot,
                bid: lot.bids?.find(b => b.id === lot.awardedBidId),
                unsuccessful: getLotStatus(lot) === 'unsuccessful',
              })),
              newMarkets.length
            ),
            stage: PROJECT_STAGES.AWARDING,
          },
          {
            timestamp: new Date(),
            actionDate: toApiDate(contractDate),
            userId: user?.id ?? '',
            action: HISTORY_ACTIONS.PASS_TO_CONTRACTING,
            details: `${newMarkets.length} marché(s) créé(s).`,
            stage: PROJECT_STAGES.CONTRACTING,
          },
        ],
      };

      await updateProject(updatedProject);

      toast({
        title: 'Contractualisation',
        description: `${newMarkets.length} marché(s) créé(s) avec succès.`,
      });

      setIsContractualizationDialogOpen(false);
      return true;
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Échec de l’enregistrement',
        description: categorizeError(error).userMessage,
      });
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  // Helper function to get lot status
  const getLotStatus = (lot: Lot): 'awarded' | 'unsuccessful' | 'waiting' => {
    const isLotClosed = project.markets?.some(
      m => m.lots.some(l => l.id === lot.id) && m.stage === PROJECT_STAGES.CLOSED
    );
    if (isLotClosed) return 'unsuccessful';
    if (lot.awardedBidId) return 'awarded';
    return 'waiting';
  };

  // Check if all lots are processed (not waiting)
  const allLotsProcessed = lots.length > 0 && lots.every(lot => getLotStatus(lot) !== 'waiting');

  return (
    <div className="space-y-4">
      {/* The task and how to do it are the Action panel's title and instruction */}
      <Card>
        <CardHeader>
          <CardTitle>Lots et offres retenues</CardTitle>
        </CardHeader>
        <CardContent>
          {/* The budget was an outline badge, which read as a status beside the real one: it is a plain right-aligned
              amount like in every other DAO table. The description (least needed to decide) comes in from xl, and
              the action buttons never wrap under each other. */}
          <Table containerClassName="rounded-md border" scrollLabel="Lots et offres retenues">
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Lot</TableHead>
                <TableHead>Titre</TableHead>
                <TableHead className="hidden xl:table-cell">Description</TableHead>
                <TableHead numeric>Budget estimé (MAD)</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lots.map(lot => {
                const lotStatus = getLotStatus(lot);

                return (
                  <TableRow key={lot.id ?? lot.lotNumber}>
                    <TableCell className="font-medium tabular-nums">{lot.lotNumber}</TableCell>
                    <TableCell className="min-w-40 max-w-sm font-medium">
                      <span className="line-clamp-2" title={lot.title}>
                        {lot.title}
                      </span>
                    </TableCell>
                    <TableCell className="hidden max-w-64 xl:table-cell">
                      <p className="line-clamp-2 text-muted-foreground" title={lot.description}>
                        {lot.description || EMPTY_CELL}
                      </p>
                    </TableCell>
                    <TableCell numeric>{formatAmount(lot.estimatedBudget)}</TableCell>
                    <TableCell>
                      {/* StatusBadge like every workflow status: text, icon and tone (« En attente » had no icon) */}
                      {lotStatus === 'awarded' && (
                        <StatusBadge tone="success" icon={Trophy}>
                          Attribué
                        </StatusBadge>
                      )}
                      {lotStatus === 'unsuccessful' && <StatusBadge tone="danger">Infructueux</StatusBadge>}
                      {lotStatus === 'waiting' && <StatusBadge tone="pending">En attente</StatusBadge>}
                    </TableCell>
                    <TableCell className="text-right">
                      {lotStatus === 'unsuccessful' ? (
                        <span className="text-muted-foreground">{EMPTY_CELL}</span>
                      ) : lotStatus === 'awarded' ? (
                        <div className="flex justify-end gap-2 whitespace-nowrap">
                          <Button size="sm" variant="outline" onClick={() => handleAwardDialogOpen(true, lot, 'view')}>
                            <Eye className="h-4 w-4" aria-hidden="true" />
                            Voir l’attributaire
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleAwardDialogOpen(true, lot, 'edit')}
                            aria-label={`Corriger l’attributaire du lot ${lot.lotNumber}`}
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                            Corriger
                          </Button>
                        </div>
                      ) : (
                        <div className="flex justify-end gap-2 whitespace-nowrap">
                          <Button size="sm" variant="outline" onClick={() => handleAwardDialogOpen(true, lot, 'add')}>
                            <Trophy className="h-4 w-4" aria-hidden="true" />
                            Ajouter l’attributaire
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => openLotInfructueuxDialog(true, lot)}
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            Infructueux
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Award Lot Dialog */}
      <Dialog open={isAwardDialogOpen} onOpenChange={handleAwardDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {isViewMode
                ? `Attributaire - Lot n°${selectedLot?.lotNumber}`
                : editingBid
                  ? `Corriger l’attributaire - Lot n°${selectedLot?.lotNumber}`
                  : `Ajouter l’attributaire - Lot n°${selectedLot?.lotNumber}`}
            </DialogTitle>
            <DialogDescription>
              {isViewMode
                ? 'Détails de l’attributaire pour ce lot.'
                : editingBid
                  ? 'Corrigez ce qui a été mal saisi. La correction est enregistrée dans l’historique.'
                  : 'Renseignez les informations de l’attributaire.'}
            </DialogDescription>
          </DialogHeader>

          {isViewMode ? (
            // View Mode - Show bid details
            (() => {
              const awardedBid = selectedLot?.bids?.find(bid => bid.id === selectedLot.awardedBidId);
              return awardedBid ? (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-muted-foreground">Lot</p>
                    <p className="font-medium">{selectedLot?.title}</p>
                    {selectedLot?.description && (
                      <p className="text-sm text-muted-foreground">{selectedLot.description}</p>
                    )}
                  </div>

                  <Separator />

                  <div className="bg-primary-subtle p-4 rounded-md space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 break-words font-semibold text-lg">{awardedBid.companyName}</span>
                      <Badge variant="outline">
                        <Trophy className="h-3 w-3" />
                        Attributaire
                      </Badge>
                    </div>
                    <div className="grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-muted-foreground">Identifiant commun de l’entreprise (ICE)</p>
                        <p className="font-medium">{awardedBid.taxId}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Montant de l’offre</p>
                        <p className="font-semibold">{formatMAD(awardedBid.amount)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Délai d’exécution</p>
                        <p className="font-medium">{awardedBid.executionTimeframe}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Date de soumission</p>
                        <p className="font-medium">
                          {awardedBid.submissionDate
                            ? formatDateTime(awardedBid.submissionDate, 'd MMMM yyyy', false)
                            : '—'}
                        </p>
                      </div>
                    </div>
                    {awardedBid.observations && (
                      <div className="pt-2">
                        <p className="text-muted-foreground text-sm">Observations</p>
                        <p className="text-sm">{awardedBid.observations}</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <p className="text-muted-foreground">Aucun attributaire trouvé pour ce lot.</p>
                </div>
              );
            })()
          ) : (
            // Add Mode - Show form
            <div className="space-y-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Lot</p>
                <p className="font-medium">{selectedLot?.title}</p>
              </div>

              {/* Bid Suggestions from all lots */}
              {(() => {
                // Get all unique bids from all lots (by company name + taxId)
                const allBids = lots.flatMap(lot => lot.bids || []);
                const uniqueBids = allBids.reduce((acc, bid) => {
                  const key = `${bid.companyName}-${bid.taxId}`;
                  if (!acc.some(b => `${b.companyName}-${b.taxId}` === key)) {
                    acc.push(bid);
                  }
                  return acc;
                }, [] as Bid[]);

                if (uniqueBids.length === 0 || editingBid) return null;

                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium">Soumissionnaires existants</Label>
                      {selectedBidFromSuggestion && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={clearBidSuggestion}
                          className="h-7 text-xs"
                        >
                          <XCircle className="h-3 w-3" />
                          Saisie manuelle
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {uniqueBids.map((bid, index) => (
                        <Button
                          key={bid.id || index}
                          type="button"
                          variant={
                            selectedBidFromSuggestion?.taxId === bid.taxId &&
                            selectedBidFromSuggestion?.companyName === bid.companyName
                              ? 'secondary'
                              : 'outline'
                          }
                          size="sm"
                          onClick={() => selectBidSuggestion(bid)}
                          className="h-auto py-2 px-3"
                        >
                          <div className="text-left">
                            <p className="font-medium">{bid.companyName}</p>
                            <p className="text-xs">ICE: {bid.taxId}</p>
                          </div>
                        </Button>
                      ))}
                    </div>
                    <Separator />
                  </div>
                );
              })()}

              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  id="company-name"
                  label="Nom de l’entreprise"
                  required
                  error={visibleAwardErrors['company-name']}
                >
                  <Input
                    value={companyName}
                    onChange={e => setCompanyName(e.target.value)}
                    placeholder="Raison sociale"
                    readOnly={!!selectedBidFromSuggestion}
                    maxLength={255}
                  />
                </FormField>
                <FormField
                  id="tax-id"
                  label="Identifiant commun de l’entreprise (ICE)"
                  hint="15 chiffres."
                  required
                  error={visibleAwardErrors['tax-id']}
                >
                  <Input
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={15}
                    value={taxId}
                    onChange={e => setTaxId(e.target.value.replace(/\D/g, '').slice(0, 15))}
                    placeholder="000000000000000"
                    readOnly={!!selectedBidFromSuggestion}
                  />
                </FormField>
                <FormField
                  id="bid-amount"
                  label="Montant de l’offre (MAD)"
                  required
                  error={visibleAwardErrors['bid-amount']}
                >
                  {/* text, not type=number: "1 250 000,50" typed the French way is kept and read right */}
                  <Input
                    inputMode="decimal"
                    autoComplete="off"
                    value={bidAmount}
                    onChange={e => setBidAmount(e.target.value)}
                    placeholder="ex. : 1 250 000,00"
                    aria-describedby="bid-amount-check"
                  />
                </FormField>
                <FormFieldset legend="Délai d’exécution" required error={visibleAwardErrors['execution-timeframe']}>
                  <div className="flex gap-2">
                    <Input
                      id="execution-timeframe"
                      inputMode="numeric"
                      autoComplete="off"
                      value={timeframeValue}
                      onChange={e => setTimeframeValue(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                      maxLength={4}
                      className="w-2/3"
                      placeholder="ex. : 6"
                      aria-label="Durée"
                      aria-invalid={!!visibleAwardErrors['execution-timeframe']}
                    />
                    <Select
                      value={timeframeUnit}
                      onValueChange={v => setTimeframeUnit(v as 'Jours' | 'Mois' | 'Années')}
                    >
                      <SelectTrigger className="w-1/3">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Jours">Jours</SelectItem>
                        <SelectItem value="Mois">Mois</SelectItem>
                        <SelectItem value="Années">Années</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </FormFieldset>
              </div>
              <AmountCheck id="bid-amount-check" amount={bidAmount} estimate={selectedLot?.estimatedBudget} />

              <FormField
                id="award-date"
                label="Date d’attribution"
                hint={
                  awardDateMin
                    ? `Entre le ${format(awardDateMin, 'dd/MM/yyyy')} et aujourd’hui.`
                    : 'Aujourd’hui au plus tard.'
                }
                required
                error={visibleAwardErrors['award-date']}
              >
                <DateField value={actionDate} onChange={setActionDate} min={awardDateMin} max={today} />
              </FormField>

              <FormField id="observations" label="Observations (facultatif)">
                <Textarea
                  value={observations}
                  onChange={e => setObservations(e.target.value)}
                  placeholder="Remarques supplémentaires…"
                />
              </FormField>
            </div>
          )}

          {/* Sticky: the form is long, the buttons stay in reach while it scrolls */}
          <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 bg-card px-6 pb-6 pt-2">
            {isViewMode ? (
              <DialogClose asChild>
                <Button variant="outline">Fermer</Button>
              </DialogClose>
            ) : (
              <>
                <Button variant="outline" disabled={isSubmitting} onClick={() => handleAwardDialogOpen(false)}>
                  Annuler
                </Button>
                <Button onClick={handleSubmitAwardedBid} loading={isSubmitting}>
                  <Trophy aria-hidden="true" />
                  {editingBid ? 'Enregistrer la correction' : 'Enregistrer l’attributaire'}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lot infructueux: same decision dialog as every other action (typed date, stays open if the save fails) */}
      <DecisionDialog
        open={isLotInfructueuxDialogOpen}
        onOpenChange={open => openLotInfructueuxDialog(open, lotToMarkUnsuccessful ?? undefined)}
        title="Marquer le lot comme infructueux ?"
        description={`Le lot n°${lotToMarkUnsuccessful?.lotNumber ?? ''} (${lotToMarkUnsuccessful?.title ?? ''}) sera marqué comme infructueux. Cette action créera un marché clôturé pour ce lot.`}
        confirmLabel="Marquer infructueux"
        tone="destructive"
        date={{ min: actionDateFloor(lastActionDate), max: new Date() }}
        onConfirm={({ date }) => handleMarkLotUnsuccessful(date ?? new Date())}
      />

      <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-start sm:justify-between">
        {/* Passing to contracting records the definitive judgement: say so before the click, not only in the dialog */}
        <div className="flex flex-col gap-1">
          <Button
            size="lg"
            disabled={!allLotsProcessed}
            className="w-full sm:w-auto"
            aria-describedby="contractualization-hint"
            onClick={() => openContractualizationDialog(true)}
          >
            <FileSignature className="h-4 w-4" aria-hidden="true" />
            Passer à la contractualisation
          </Button>
          <p id="contractualization-hint" className="text-sm text-muted-foreground">
            Vaut jugement définitif : les attributions ne pourront plus être corrigées.
          </p>
        </div>
        <DecisionDialog
          open={isContractualizationDialogOpen}
          onOpenChange={openContractualizationDialog}
          title="Prononcer le jugement définitif ?"
          description="Passer à la contractualisation enregistre le jugement définitif de l’appel d’offres. Cette décision est définitive."
          confirmLabel="Prononcer le jugement définitif"
          date={{ label: 'Date du jugement définitif', min: actionDateFloor(lastActionDate), max: new Date() }}
          onConfirm={({ date }) => handlePassToContractualization(date ?? new Date())}
        >
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Les attributions sont figées : aucun attributaire ne pourra plus être corrigé.</li>
            <li>
              {contractualizationMarketCount} marché{contractualizationMarketCount > 1 ? 's sont créés' : ' est créé'}{' '}
              (un par attributaire), à l’étape de contractualisation.
            </li>
            <li>Le jugement définitif apparaît dans l’historique du dossier à la date choisie.</li>
          </ul>
        </DecisionDialog>
        <ActionDialogWithDate
          triggerButton={
            <Button size="lg" variant="outline" className="w-full text-destructive sm:w-auto">
              <OctagonX className="h-4 w-4" />
              Marquer l’appel d’offres comme infructueux
            </Button>
          }
          title="Déclarer l’appel d’offres infructueux ?"
          description="Le dossier sera clôturé sans attribution et le Service Technique en sera informé. Cette action est irréversible."
          onConfirm={date => handleDeclareUnsuccessful(date)}
          lastActionDate={lastActionDate}
          confirmButtonVariant="destructive"
          confirmButtonText="Déclarer infructueux"
        />
      </div>
    </div>
  );
}
