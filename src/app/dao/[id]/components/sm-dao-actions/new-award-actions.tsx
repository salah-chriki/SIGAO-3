"use client";
import { Button } from "@/components/ui/button";
import { actionDateDisabled } from '@/lib/action-date';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { type Project, type Lot, type Bid, type Market, PROJECT_STAGES } from "@/lib/types";
import { AlertTriangle, Trophy, FileSignature, OctagonX, CalendarIcon, XCircle, Eye } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { toApiDate, formatDateTime } from "@/lib/formatDateTime";
import { Separator } from "@/components/ui/separator";
import { useProjectStore } from "@/stores/project-store";
import { toast } from "@/hooks/use-toast";
import { HISTORY_ACTIONS } from "@/lib/organization";
import { useAuthStore } from "@/stores/auth-store";
import { useNotificationStore } from "@/stores/notification-store";

interface NewAwardActionsProps {
    project: Project;
}

export function NewAwardActions({ project }: NewAwardActionsProps) {
    console.log(project);

    const { user } = useAuthStore();
    const { updateProject } = useProjectStore((state) => ({ updateProject: state.updateProject }));
    const { addNotification } = useNotificationStore();

    const lots = project.dao?.lots ?? [];

    const [actionDate, setActionDate] = useState<Date | undefined>();
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [selectedLot, setSelectedLot] = useState<Lot | null>(null);
    const [isAwardDialogOpen, setIsAwardDialogOpen] = useState(false);
    const [isViewMode, setIsViewMode] = useState(false);
    const [isInfructueuxDialogOpen, setIsInfructueuxDialogOpen] = useState(false);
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

    const openInfructueuxDialog = (open: boolean) => {
        setIsInfructueuxDialogOpen(open);
        if (open) {
            const today = new Date();
            const defaultDate = today;
            setActionDate(defaultDate);
        } else {
            setActionDate(undefined);
        }
    };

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

    const handleAwardDialogOpen = (open: boolean, lot?: Lot, viewMode: boolean = false) => {
        setIsAwardDialogOpen(open);
        setIsViewMode(viewMode);
        if (open) {
            setSelectedLot(lot || null);
            const today = new Date();
            const defaultDate = today;
            setActionDate(defaultDate);
        } else {
            setSelectedLot(null);
            setActionDate(undefined);
            resetForm();
            setIsViewMode(false);
        }
    };

    const handleSubmitAwardedBid = async () => {
        if (!selectedLot?.id || !companyName || !taxId || !bidAmount || !timeframeValue || !actionDate) return;
        if (!selectedBidFromSuggestion && !isIceValid) return;

        setIsSubmitting(true);
        try {
            const newBid: Omit<Bid, 'id'> = {
                companyName,
                taxId,
                amount: parseFloat(bidAmount),
                executionTimeframe: `${timeframeValue} ${timeframeUnit}`,
                submissionDate: toApiDate(actionDate),
                observations,
            };
            await handleConfirmAward(newBid, selectedLot, actionDate);
            handleAwardDialogOpen(false);
        } finally {
            setIsSubmitting(false);
        }
    };

    // The Moroccan ICE (Identifiant Commun de l'Entreprise) is exactly 15 digits.
    const isIceValid = /^\d{15}$/.test(taxId);
    const iceError = taxId.length === 0
        ? null
        : !isIceValid
            ? "L'ICE doit contenir exactement 15 chiffres."
            : null;

    // When a suggested bid is picked, the ICE is inherited from existing data and
    // the field is read-only, so skip the format rule for it.
    const isIceAcceptable = selectedBidFromSuggestion ? !!taxId : isIceValid;
    const isFormValid = companyName && isIceAcceptable && bidAmount && timeframeValue && actionDate;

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

    const handleMarkLotUnsuccessful = async () => {
        if (!lotToMarkUnsuccessful?.id || !actionDate) return;
        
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
                        userId: user?.id!, 
                        action: HISTORY_ACTIONS.LOT_UNSUCCESSFUL,
                        details: `Le lot n°${lotToMarkUnsuccessful.lotNumber} (${lotToMarkUnsuccessful.title}) a été déclaré infructueux.`, 
                        stage: project.stage 
                    },
                ]
            };
            
            await updateProject(updatedProject);
            
            toast({ 
                variant: 'destructive', 
                title: 'Lot Infructueux', 
                description: `Le lot n°${lotToMarkUnsuccessful.lotNumber} a été marqué comme infructueux.` 
            });
            
            setIsLotInfructueuxDialogOpen(false);
            setLotToMarkUnsuccessful(null);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (lots.length === 0) {
        return (
            <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Aucun lot disponible</AlertTitle>
                <AlertDescription>
                    Ajoutez d'abord des lots au DAO pour pouvoir attribuer le marché.
                </AlertDescription>
            </Alert>
        );
    }

    const handleDeclareUnsuccessful = async (actionDate: Date) => {
        const updatedProject: Project = {
            ...project,
            dao: { ...project.dao, stage: PROJECT_STAGES.CLOSED },            
            history: [{ timestamp: new Date(), actionDate: toApiDate(actionDate), userId: user?.id!, action: HISTORY_ACTIONS.TENDER_UNSUCCESSFUL, stage: PROJECT_STAGES.CLOSED }]
        };
        await updateProject(updatedProject);

        await addNotification({
            userRole: 'ST',
            actorId: user?.id!,
            projectId: project.id!,
            message: `L'appel d'offres pour "${project.name}" a été déclaré infructueux.`,
        });

        toast({ variant: 'destructive', title: 'Déclaré Infructueux', description: "L'appel d'offres a été déclaré infructueux et le dossier est clôturé." });
    };

    const handleConfirmAward = async (newBid: Bid, lot: Lot, actionDate: Date) => {
        // Find the lot to update
        const updatedLots = project.dao.lots.map(l => {
            if (l.id === lot.id) {
                return {
                    ...l,
                    bids: [...(l.bids || []), newBid]
                };
            }
            return l;
        });
        const updatedProject: Project = {
            ...project,
            dao: {
                ...project.dao,
                lots: updatedLots,
                stage: PROJECT_STAGES.AWARDING
            },
            history: [
                { timestamp: new Date(), actionDate: toApiDate(actionDate), userId: user?.id!, action: HISTORY_ACTIONS.LOT_AWARDED, details: `Le marché du lot ${lot.lotNumber} a été attribué à ${newBid.companyName}.`, stage: PROJECT_STAGES.AWARDING },
            ]
        };
        console.log(updatedProject);
        
        await updateProject(updatedProject);

        toast({ title: 'L\'ajout de l\'attribution', description: 'L\'attribution ajoutée avec succès' });
    };

    const handlePassToContractualization = async (contractDate: Date) => {
        setIsSubmitting(true);
        try {            
            // Group lots by taxId of their awarded bid
            const lotsByTaxId = lots.reduce((acc, lot) => {
                const awardedBid = lot.bids?.find(bid => bid.id === lot.awardedBidId);
                if (awardedBid) {
                    const key = awardedBid.taxId;
                    if (!acc[key]) {
                        acc[key] = [];
                    }
                    acc[key].push(lot);
                }
                return acc;
            }, {} as Record<string, Lot[]>);

            // Create markets for each group
            const newMarkets: Market[] = Object.entries(lotsByTaxId).map(([taxId, groupedLots]) => ({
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
                  userId: user?.id!,
                  action: HISTORY_ACTIONS.DEFINITIVE_JUDGEMENT,
                  stage: PROJECT_STAGES.AWARDING,
                },
                {
                  timestamp: new Date(),
                  actionDate: toApiDate(contractDate),
                  userId: user?.id!,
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
            <div className="space-y-1">
                <h3 className="text-lg font-semibold">Attribuer le Marché par Lot</h3>
                <p className="text-sm text-muted-foreground">
                    Attribuez chaque lot au soumissionnaire retenu avant de passer à la contractualisation.
                </p>
            </div>

            <Card>
                <CardHeader className="pb-0">
                    <CardTitle className="text-base">Lots et offres retenues</CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Lot</TableHead>
                                <TableHead>Titre</TableHead>
                                <TableHead>Budget estimé</TableHead>
                                <TableHead className="w-48">Description</TableHead>
                                <TableHead>Statut</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {lots.map((lot) => {
                                const lotStatus = getLotStatus(lot);
                                
                                return (
                                    <TableRow key={lot.id ?? lot.lotNumber}>
                                        <TableCell className="font-semibold">{lot.lotNumber}</TableCell>
                                        <TableCell className="font-medium">{lot.title}</TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="font-normal">
                                                {lot.estimatedBudget?.toLocaleString("fr-FR") ?? "-"} MAD
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="max-w-48 w-48">
                                            <p className="text-sm text-muted-foreground line-clamp-2" title={lot.description}>
                                                {lot.description || "—"}
                                            </p>
                                        </TableCell>
                                        <TableCell>
                                            {lotStatus === 'awarded' && (
                                                <Badge variant="default" className="bg-green-600">
                                                    <Trophy className="mr-1 h-3 w-3" />
                                                    Attribué
                                                </Badge>
                                            )}
                                            {lotStatus === 'unsuccessful' && (
                                                <Badge variant="destructive">
                                                    <XCircle className="mr-1 h-3 w-3" />
                                                    Infructueux
                                                </Badge>
                                            )}
                                            {lotStatus === 'waiting' && (
                                                <Badge variant="secondary">
                                                    En attente
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {lotStatus === 'unsuccessful' ? (
                                                <span className="text-muted-foreground text-sm">—</span>
                                            ) : lotStatus === 'awarded' ? (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => handleAwardDialogOpen(true, lot, true)}
                                                >
                                                    <Eye className="mr-2 h-4 w-4" />
                                                    Voir l'attributaire
                                                </Button>
                                            ) : (
                                                <div className="flex gap-2 justify-end">
                                                    <Button
                                                        size="sm"
                                                        onClick={() => handleAwardDialogOpen(true, lot, false)}
                                                    >
                                                        <Trophy className="mr-2 h-4 w-4" />
                                                        Ajouter l'attributaire
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="destructive"
                                                        onClick={() => openLotInfructueuxDialog(true, lot)}
                                                    >
                                                        <XCircle className="mr-2 h-4 w-4" />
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
                            {isViewMode ? `Attributaire - Lot n°${selectedLot?.lotNumber}` : `Ajouter l'attributaire - Lot n°${selectedLot?.lotNumber}`}
                        </DialogTitle>
                        <DialogDescription>
                            {isViewMode ? 'Détails de l\'attributaire pour ce lot.' : 'Renseignez les informations de l\'attributaire.'}
                        </DialogDescription>
                    </DialogHeader>

                    {isViewMode ? (
                        // View Mode - Show bid details
                        (() => {
                            const awardedBid = selectedLot?.bids?.find((bid) => bid.id === selectedLot.awardedBidId);
                            return awardedBid ? (
                                <div className="py-4 space-y-4">
                                    <div className="space-y-2">
                                        <Label className="text-sm font-medium text-muted-foreground">Lot</Label>
                                        <p className="font-medium">{selectedLot?.title}</p>
                                        {selectedLot?.description && (
                                            <p className="text-sm text-muted-foreground">{selectedLot.description}</p>
                                        )}
                                    </div>

                                    <Separator />

                                    <div className="bg-primary/5 p-4 rounded-lg space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="font-semibold text-lg">{awardedBid.companyName}</span>
                                            <Badge variant="outline" className="ml-2">
                                                <Trophy className="mr-1 h-3 w-3" />
                                                Attributaire
                                            </Badge>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3 text-sm">
                                            <div>
                                                <p className="text-muted-foreground">Identifiant Commun de l'Entreprise (ICE)</p>
                                                <p className="font-medium">{awardedBid.taxId}</p>
                                            </div>
                                            <div>
                                                <p className="text-muted-foreground">Montant de l'offre</p>
                                                <p className="font-semibold">{awardedBid.amount?.toLocaleString('fr-FR')} MAD</p>
                                            </div>
                                            <div>
                                                <p className="text-muted-foreground">Délai d'exécution</p>
                                                <p className="font-medium">{awardedBid.executionTimeframe}</p>
                                            </div>
                                            <div>
                                                <p className="text-muted-foreground">Date de soumission</p>
                                                <p className="font-medium">{awardedBid.submissionDate ? formatDateTime(awardedBid.submissionDate, 'd MMM yyyy', false) : '-'}</p>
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
                                <div className="py-4">
                                    <p className="text-muted-foreground">Aucun attributaire trouvé pour ce lot.</p>
                                </div>
                            );
                        })()
                    ) : (
                        // Add Mode - Show form
                        <div className="py-1 space-y-3">
                            <div>
                                <Label className="text-sm font-medium text-muted-foreground">Lot</Label>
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
                                
                                if (uniqueBids.length === 0) return null;
                                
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
                                                    <XCircle className="mr-1 h-3 w-3" />
                                                    Saisie manuelle
                                                </Button>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {uniqueBids.map((bid, index) => (
                                                <Button
                                                    key={bid.id || index}
                                                    type="button"
                                                    variant={selectedBidFromSuggestion?.taxId === bid.taxId && selectedBidFromSuggestion?.companyName === bid.companyName ? "default" : "outline"}
                                                    size="sm"
                                                    onClick={() => selectBidSuggestion(bid)}
                                                    className="h-auto py-2 px-3"
                                                >
                                                    <div className="text-left">
                                                        <p className="font-medium">{bid.companyName}</p>
                                                        <p className="text-xs opacity-70">ICE: {bid.taxId}</p>
                                                    </div>
                                                </Button>
                                            ))}
                                        </div>
                                        <Separator />
                                    </div>
                                );
                            })()}

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="company-name">Nom de l'entreprise *</Label>
                                    <Input
                                        id="company-name"
                                        value={companyName}
                                        onChange={(e) => setCompanyName(e.target.value)}
                                        placeholder="Nom de l'entreprise"
                                        disabled={!!selectedBidFromSuggestion}
                                        required
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="tax-id">Identifiant Commun de l'Entreprise (ICE) *</Label>
                                    <Input
                                        id="tax-id"
                                        inputMode="numeric"
                                        maxLength={15}
                                        value={taxId}
                                        onChange={(e) => setTaxId(e.target.value.replace(/\D/g, '').slice(0, 15))}
                                        placeholder="ICE"
                                        disabled={!!selectedBidFromSuggestion}
                                        aria-invalid={!selectedBidFromSuggestion && iceError !== null}
                                        className={cn(!selectedBidFromSuggestion && iceError && "border-destructive focus-visible:ring-destructive")}
                                        required
                                    />
                                    {!selectedBidFromSuggestion && iceError && (
                                        <p className="text-xs text-destructive">{iceError}</p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="bid-amount">Montant de l'offre (MAD) *</Label>
                                    <Input
                                        id="bid-amount"
                                        type="number"
                                        value={bidAmount}
                                        onChange={(e) => setBidAmount(e.target.value)}
                                        placeholder="0.00"
                                        required
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="execution-timeframe">Délai d'Exécution *</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            id="execution-timeframe"
                                            type="number"
                                            value={timeframeValue}
                                            onChange={(e) => setTimeframeValue(e.target.value)}
                                            className="w-2/3"
                                            placeholder="0"
                                            required
                                        />
                                        <Select value={timeframeUnit} onValueChange={(v) => setTimeframeUnit(v as 'Jours' | 'Mois' | 'Années')}>
                                            <SelectTrigger className="w-1/3"><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Jours">Jours</SelectItem>
                                                <SelectItem value="Mois">Mois</SelectItem>
                                                <SelectItem value="Années">Années</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>Date d'attribution *</Label>
                                <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            className={cn(
                                                "w-full justify-start text-left font-normal",
                                                !actionDate && "text-muted-foreground"
                                            )}
                                        >
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {actionDate ? (
                                                format(actionDate, 'd MMMM yyyy', { locale: fr })
                                            ) : (
                                                <span>Choisir une date</span>
                                            )}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0">
                                        <Calendar disabled={actionDateDisabled(lastActionDate)}
                                            mode="single"
                                            selected={actionDate}
                                            onSelect={(d) => {
                                                setActionDate(d);
                                                setIsDatePickerOpen(false);
                                            }}
                                            initialFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="observations">Observations (Optionnel)</Label>
                                <Textarea
                                    id="observations"
                                    value={observations}
                                    onChange={(e) => setObservations(e.target.value)}
                                    placeholder="Remarques supplémentaires..."
                                />
                            </div>
                        </div>
                    )}

                    <DialogFooter className="flex-col sm:flex-row gap-2">
                        {isViewMode ? (
                            <DialogClose asChild>
                                <Button variant="outline">Fermer</Button>
                            </DialogClose>
                        ) : (
                            <div className="flex gap-2 w-full justify-end">
                                <DialogClose asChild>
                                    <Button variant="outline">Annuler</Button>
                                </DialogClose>
                                <Button
                                    onClick={handleSubmitAwardedBid}
                                    disabled={!isFormValid || isSubmitting}
                                >
                                    <Trophy className="mr-2 h-4 w-4" />
                                    {isSubmitting ? 'Enregistrement...' : 'Enregistrer l\'attributaire'}
                                </Button>
                            </div>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Lot Infructueux Confirmation Dialog */}
            <Dialog open={isLotInfructueuxDialogOpen} onOpenChange={openLotInfructueuxDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Marquer le lot comme infructueux ?</DialogTitle>
                        <DialogDescription>
                            Le lot n°{lotToMarkUnsuccessful?.lotNumber} ({lotToMarkUnsuccessful?.title}) sera marqué comme infructueux. Cette action créera un marché clôturé pour ce lot.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-4">
                        <Label>Date de l'action</Label>
                        <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    className={cn(
                                        "w-full justify-start text-left font-normal",
                                        !actionDate && "text-muted-foreground"
                                    )}
                                >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {actionDate ? (
                                        format(actionDate, 'd MMMM yyyy', { locale: fr })
                                    ) : (
                                        <span>Choisir une date</span>
                                    )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                                <Calendar disabled={actionDateDisabled(lastActionDate)}
                                    mode="single"
                                    selected={actionDate}
                                    onSelect={(d) => {
                                        setActionDate(d);
                                        setIsDatePickerOpen(false);
                                    }}
                                    initialFocus
                                />
                            </PopoverContent>
                        </Popover>
                    </div>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="outline">Annuler</Button>
                        </DialogClose>
                        <Button
                            variant="destructive"
                            onClick={handleMarkLotUnsuccessful}
                            disabled={!actionDate || isSubmitting}
                        >
                            <XCircle className="mr-2 h-4 w-4" />
                            {isSubmitting ? 'Enregistrement...' : 'Confirmer'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <Dialog open={isContractualizationDialogOpen} onOpenChange={openContractualizationDialog}>
                    <DialogTrigger asChild>
                        <Button 
                            size="lg" 
                            disabled={!allLotsProcessed} 
                            className="w-full sm:w-auto"
                        >
                            <FileSignature className="mr-2 h-4 w-4" />
                            Passer à la contractualisation
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Passer à la contractualisation ?</DialogTitle>
                            <DialogDescription>
                                Cette action va créer les marchés pour les lots attribués et passer le projet à l'étape de contractualisation.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-2 py-4">
                            <Label>Date de l'action</Label>
                            <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className={cn(
                                            "w-full justify-start text-left font-normal",
                                            !actionDate && "text-muted-foreground"
                                        )}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {actionDate ? (
                                            format(actionDate, 'd MMMM yyyy', { locale: fr })
                                        ) : (
                                            <span>Choisir une date</span>
                                        )}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0">
                                    <Calendar disabled={actionDateDisabled(lastActionDate)}
                                        mode="single"
                                        selected={actionDate}
                                        onSelect={(d) => {
                                            setActionDate(d);
                                            setIsDatePickerOpen(false);
                                        }}
                                        initialFocus
                                    />
                                </PopoverContent>
                            </Popover>
                        </div>
                        <DialogFooter>
                            <DialogClose asChild>
                                <Button variant="outline">Annuler</Button>
                            </DialogClose>
                            <Button
                                onClick={() => handlePassToContractualization(actionDate!)}
                                disabled={!actionDate || isSubmitting}
                            >
                                <FileSignature className="mr-2 h-4 w-4" />
                                {isSubmitting ? 'En cours...' : 'Confirmer'}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
                <Dialog onOpenChange={openInfructueuxDialog}>
                    <DialogTrigger asChild>
                        <Button
                            size="lg"
                            variant="destructive"
                            className="w-full sm:w-auto"
                        >
                            <OctagonX className="mr-2 h-4 w-4" />
                            Marquer l'appel d'offres comme infructueux
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Déclarer l'appel d'offres infructueux ?</DialogTitle>
                            <DialogDescription>
                                Cette action est irréversible. Le projet sera retourné à l'étape "Elaboration" et devra être soumis à nouveau pour validation.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-2 py-4">
                            <Label>Date de l'action</Label>
                            <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className={cn(
                                            "w-full justify-start text-left font-normal",
                                            !actionDate && "text-muted-foreground"
                                        )}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {actionDate ? (
                                            format(actionDate, 'd MMMM yyyy', { locale: fr })
                                        ) : (
                                            <span>Choisir une date</span>
                                        )}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0">
                                    <Calendar disabled={actionDateDisabled(lastActionDate)}
                                        mode="single"
                                        selected={actionDate}
                                        onSelect={(d) => {
                                            setActionDate(d);
                                            setIsDatePickerOpen(false);
                                        }}
                                        initialFocus
                                    />
                                </PopoverContent>
                            </Popover>
                        </div>
                        <DialogFooter>
                            <DialogClose asChild>
                                <Button variant="outline">Annuler</Button>
                            </DialogClose>
                            <DialogClose asChild>
                                <Button
                                    onClick={() => handleDeclareUnsuccessful(actionDate!)}
                                    className="bg-destructive hover:bg-destructive/90"
                                    disabled={!actionDate}
                                >
                                    Confirmer
                                </Button>
                            </DialogClose>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        </div>
    );
}
