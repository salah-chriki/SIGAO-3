
'use client';

import { useState, useMemo } from "react";
import type { Project, User } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PlusCircle, CalendarIcon } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useErrorHandler } from "@/hooks/useErrorHandler";
import { useProjectStore } from "@/stores/project-store";
import type { Bid } from "@/lib/types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { HISTORY_ACTIONS } from "@/lib/organization";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface AddSubmissionDialogProps {
    project: Project;
    user: User;
}

export function AddSubmissionDialog({ project, user }: AddSubmissionDialogProps) {
    const { toast } = useToast();
    const { handleApiError, showSuccess } = useErrorHandler();
    const { updateProject } = useProjectStore();

    const [isSubmissionDialogOpen, setIsSubmissionDialogOpen] = useState(false);
    const [submissionFile, setSubmissionFile] = useState<File | null>(null);
    const [submissionCompanyName, setSubmissionCompanyName] = useState('');
    const [submissionTaxId, setSubmissionTaxId] = useState('');
    const [submissionBidAmount, setSubmissionBidAmount] = useState('');
    const [submissionObservations, setSubmissionObservations] = useState('');
    const [actionDate, setActionDate] = useState<Date>();
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

    const [timeframeValue, setTimeframeValue] = useState('');
    const [timeframeUnit, setTimeframeUnit] = useState<'Jours' | 'Mois' | 'Années'>('Mois');
    
    const publicationDate = useMemo(() => {
        const publishEvent = project.history.find(h => h.action === HISTORY_ACTIONS.TENDER_PUBLISHED);
        if (publishEvent) {
            return new Date(publishEvent.actionDate ?? publishEvent.timestamp);
        }
        if (project.history.length === 0) return new Date();
        const dates = project.history
            .map(h => new Date(h.actionDate ?? h.timestamp))
            .sort((a, b) => b.getTime() - a.getTime());
        return dates[0];
    }, [project.history]);

    const handleDialogOpen = (open: boolean) => {
        if (!open) {
            resetSubmissionForm();
        } else {
            const today = new Date();
            const defaultDate = publicationDate > today ? publicationDate : today;
            setActionDate(defaultDate);
        }
        setIsSubmissionDialogOpen(open);
    };

    const resetSubmissionForm = () => {
        setSubmissionFile(null);
        setSubmissionCompanyName('');
        setSubmissionTaxId('');
        setSubmissionBidAmount('');
        setTimeframeValue('');
        setTimeframeUnit('Mois');
        setSubmissionObservations('');
        setActionDate(undefined);
    };

    const handleAddSubmission = async () => {
        if (!submissionCompanyName || !submissionTaxId || !submissionBidAmount || !timeframeValue || !submissionFile || !actionDate) {
            const errorDetails = handleApiError(new Error('Veuillez remplir tous les champs obligatoires et sélectionner un fichier.'), 'validation de formulaire');
            toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
            return;
        }

        try {
            const newBid: Bid = {
                documents: [{ name: submissionFile.name, url: '#' }], // Placeholder URL
                companyName: submissionCompanyName,
                taxId: submissionTaxId,
                amount: parseFloat(submissionBidAmount),
                executionTimeframe: `${timeframeValue} ${timeframeUnit}`,
                submissionDate: actionDate,
                observations: submissionObservations,
            };

            const updatedProject: Project = {
                ...project,
                bids: [...(project.bids || []), newBid],
                history: [
                    { id: `hist-${Date.now()}`, timestamp: new Date(), actionDate: actionDate, userId: user.id, action: `${HISTORY_ACTIONS.MANUAL_BID_ADDED} pour ${newBid.companyName}`, stage: project.stage },
                ]
            };
            await updateProject(updatedProject);
            showSuccess('Soumission Ajoutée!', `L'offre de ${newBid.companyName} a été enregistrée.`);

            resetSubmissionForm();
            setIsSubmissionDialogOpen(false);
        } catch (error) {
            handleApiError(error, 'ajout de la soumission');
        }
    };

    return (
        <Dialog open={isSubmissionDialogOpen} onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild>
                <Button variant="outline"><PlusCircle className="mr-2 h-4 w-4" />Ajouter une Soumission</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>Ajouter une Soumission Manuellement</DialogTitle>
                    <DialogDescription>Enregistrez une offre reçue hors système.</DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                         <div className="space-y-2">
                            <Label htmlFor="company-name">Nom de l'entreprise</Label>
                            <Input id="company-name" value={submissionCompanyName} onChange={(e) => setSubmissionCompanyName(e.target.value)} required />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="tax-id">Identifiant Fiscal</Label>
                            <Input id="tax-id" value={submissionTaxId} onChange={(e) => setSubmissionTaxId(e.target.value)} required />
                        </div>
                         <div className="space-y-2">
                            <Label htmlFor="bid-amount">Montant de l'offre (MAD)</Label>
                            <Input id="bid-amount" type="number" value={submissionBidAmount} onChange={(e) => setSubmissionBidAmount(e.target.value)} required />
                        </div>
                        <div className="space-y-2">
                             <Label htmlFor="execution-timeframe">Délai d'Exécution</Label>
                            <div className="flex gap-2">
                                <Input id="execution-timeframe" type="number" value={timeframeValue} onChange={e => setTimeframeValue(e.target.value)} className="w-2/3" required />
                                <Select value={timeframeUnit} onValueChange={(v) => setTimeframeUnit(v as any)}>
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
                        <Label>Date de soumission</Label>
                        <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}><PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: publicationDate }} /></PopoverContent></Popover>
                    </div>
                   
                    <div className="space-y-2">
                        <Label htmlFor="submission-file">Fichier de l'offre</Label>
                        <Input id="submission-file" type="file" onChange={(e) => setSubmissionFile(e.target.files ? e.target.files[0] : null)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="submission-observations">Observations (Optionnel)</Label>
                        <Textarea id="submission-observations" value={submissionObservations} onChange={(e) => setSubmissionObservations(e.target.value)} placeholder="Remarques supplémentaires..." />
                    </div>
                </div>
                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="outline">Annuler</Button>
                    </DialogClose>
                    <Button onClick={handleAddSubmission} disabled={!submissionCompanyName || !submissionTaxId || !submissionBidAmount || !timeframeValue || !actionDate}>Enregistrer la Soumission</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
