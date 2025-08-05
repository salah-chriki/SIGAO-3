
'use client';

import type { Project, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, FileText, Landmark, X, CalendarIcon, Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useProjectStore } from '@/stores/project-store';
import { useUserStore } from '@/stores/user-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn, completePreviousStage } from '@/lib/utils';

interface TpDaoViewProps {
  project: Project;
  user: User;
}

export default function TpDaoView({ project, user }: TpDaoViewProps) {
    const updateProject = useProjectStore((state) => state.updateProject);
    const { allUsers } = useUserStore();
    const { addNotification } = useNotificationStore();
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();

    const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
    const [comments, setComments] = useState('');
    const [actionDate, setActionDate] = useState<Date | undefined>();
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();

    const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    const isPaymentStage = project.payment?.status === 'En examen TP';
    const awardedBid = project.bids?.find(b => b.id === project.awardedBidId);
    
    const lastActionDate = useMemo(() => {
        if (project.history.length === 0) return new Date();
        const dates = project.history
            .map(h => new Date(h.actionDate ?? h.timestamp))
            .sort((a, b) => b.getTime() - a.getTime());
        return dates[0];
    }, [project.history]);

    const handleDialogOpen = (open: boolean) => {
        if (!open) {
            setIsDatePickerOpen(false);
            return;
        }
        const today = new Date();
        const defaultDate = lastActionDate > today ? lastActionDate : today;
        setActionDate(defaultDate);
    };

    const handleApprovePayment = async (submissionDate: Date) => {
        if (!project.payment) return;
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                payment: { ...project.payment, status: 'Payé' },
                history: [
                    { id: `hist-${Date.now()}`, timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: 'Paiement validé et signé', stage: project.stage },
                ]
            };
            await updateProject(updatedProject);

            const smUser = allUsers.find(u => u.role === 'SM' && u.directionId === project.directionId);
            if (smUser) {
                await addNotification({
                    userId: smUser.id,
                    actorId: user.id,
                    projectId: project.id,
                    projectName: project.name,
                    message: `Le paiement pour "${project.name}" a été effectué.`,
                });
            }
            
            toast({ title: 'Approuvé!', description: "Le paiement pour ce projet a été approuvé et signé." });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: "Une erreur est survenue lors de l'approbation du paiement." });
        } finally {
            setIsLoading(false);
        }
    };

    const handleRejectPayment = async (submissionDate: Date) => {
        if (!comments) {
            toast({ variant: 'destructive', title: 'Erreur', description: 'La raison du rejet est obligatoire.' });
            return;
        }
        if (!project.payment) return;
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                payment: { ...project.payment, status: 'Rejeté par TP', tpRemarks: comments },
                history: [
                    { id: `hist-${Date.now()}`, timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: 'Dossier de paiement rejeté', details: comments, stage: project.stage },
                ]
            };
            await updateProject(updatedProject);

            const smUser = allUsers.find(u => u.role === 'SM' && u.directionId === project.directionId);
            if (smUser) {
                await addNotification({
                    userId: smUser.id,
                    actorId: user.id,
                    projectId: project.id,
                    projectName: project.name,
                    message: `Le dossier de paiement pour "${project.name}" a été rejeté par le Trésorier Payeur.`,
                });
            }

            toast({ variant: 'destructive', title: 'Rejeté!', description: "Le dossier de paiement a été rejeté et retourné." });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: "Une erreur est survenue lors du rejet du paiement." });
        } finally {
            setIsLoading(false);
        }
    };

    if (!isPaymentStage) {
        return (
             <Card>
                <CardHeader><CardTitle>Accès non requis</CardTitle></CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Votre intervention n'est pas requise à ce stade du projet.</p>
                </CardContent>
            </Card>
        );
    }

    const pmDirectionAbbr = projectMaster ? directionAbbrMap.get(projectMaster.directionId) : '';
    const pmDivisionAbbr = projectMaster ? divisionAbbrMap.get(projectMaster.divisionId) : '';
    
    return (
        <div className="grid md:grid-cols-3 gap-6">
            <Card className="md:col-span-2">
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <Landmark className="w-8 h-8 text-primary" />
                        <div>
                            <CardTitle>Dossier de Paiement à Examiner</CardTitle>
                            <CardDescription>{project.name}</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid md:grid-cols-2 gap-4 text-sm">
                        <div className="p-4 border rounded-lg bg-muted/50">
                            <p className="text-xs font-semibold text-muted-foreground">Projet</p>
                             {projectMaster ? (
                                <Dialog>
                                    <DialogTrigger asChild>
                                        <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-bold leading-tight">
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
                                        <div className="grid gap-4 py-4 text-sm">
                                            <div className="space-y-1">
                                                <p className="font-medium text-muted-foreground">Description</p>
                                                <p className="text-muted-foreground">{projectMaster.description}</p>
                                            </div>
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Direction</p>
                                                    <p>{pmDirectionAbbr}</p>
                                                </div>
                                                 <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Division</p>
                                                    <p>{pmDivisionAbbr}</p>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Priorité</p>
                                                    <p><Badge variant="outline">{projectMaster.priority}</Badge></p>
                                                </div>
                                                 <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Date prévue pour le lancement</p>
                                                    <p>{format(new Date(projectMaster.startDate), 'd MMMM yyyy', { locale: fr })}</p>
                                                </div>
                                            </div>
                                        </div>
                                    </DialogContent>
                                </Dialog>
                            ) : (
                                <p className="font-bold">N/A</p>
                            )}
                        </div>
                        <div className="p-4 border rounded-lg bg-muted/50">
                            <p className="text-xs font-semibold text-muted-foreground">Direction &amp; Division</p>
                            <p className="font-bold">{directionAbbrMap.get(project.directionId) || project.directionId} &gt; {divisionAbbrMap.get(project.divisionId) || project.divisionId}</p>
                        </div>
                        <div className="p-4 border rounded-lg bg-muted/50">
                            <p className="text-xs font-semibold text-muted-foreground">Attributaire</p>
                            <p className="font-bold">{awardedBid?.companyName || 'N/A'}</p>
                        </div>
                        <div className="p-4 border rounded-lg bg-muted/50">
                            <p className="text-xs font-semibold text-muted-foreground">Montant à Payer</p>
                            <p className="font-bold text-accent">{awardedBid?.amount?.toLocaleString('fr-FR') ?? 'N/A'} MAD</p>
                        </div>
                    </div>
                    
                    <div className="space-y-4">
                        <div className="flex flex-wrap gap-4">
                            <Button variant="outline" asChild>
                                <a href={project.payment?.paymentFileUrl} target="_blank"><FileText className="mr-2 h-4 w-4"/>Voir le dossier de paiement</a>
                            </Button>
                             <Button variant="outline" asChild>
                                <a href={project.payment?.paymentOrderUrl} target="_blank"><FileText className="mr-2 h-4 w-4"/>Voir l'ordre de paiement</a>
                            </Button>
                        </div>
                        <DaoDocumentList documents={project.dao.documents || []} title="Documents de référence du DAO" />
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Votre Décision</CardTitle>
                    <CardDescription>Approuvez le paiement ou rejetez le dossier.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="comments">Raison du Rejet (si applicable)</Label>
                        <Textarea 
                            id="comments" 
                            placeholder="Expliquez la raison du rejet... (obligatoire)" 
                            value={comments}
                            onChange={(e) => setComments(e.target.value)}
                            disabled={isLoading}
                        />
                    </div>
                </CardContent>
                <CardFooter className="flex flex-col gap-2">
                     <Dialog onOpenChange={handleDialogOpen}>
                        <DialogTrigger asChild>
                            <Button className="w-full bg-green-600 hover:bg-green-700" disabled={isLoading}>
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                                Valider et Signer le Paiement
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Confirmer le paiement ?</DialogTitle>
                                <DialogDescription>
                                    Cette action est finale. Le paiement sera effectué et le projet sera considéré comme payé. Les fonds seront transférés au prestataire.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-2 py-4">
                                <Label>Date de l'action</Label>
                                <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                    <PopoverTrigger asChild>
                                        <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")} disabled={isLoading}>
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0">
                                        <Calendar mode="single" selected={actionDate} onSelect={(d) => {if(d) setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} />
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <DialogFooter>
                                <DialogClose asChild><Button variant="outline" disabled={isLoading}>Annuler</Button></DialogClose>
                                <DialogClose asChild>
                                    <Button onClick={() => handleApprovePayment(actionDate!)} disabled={!actionDate || isLoading}>
                                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                        Valider et Payer
                                    </Button>
                                </DialogClose>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                     <Dialog onOpenChange={handleDialogOpen}>
                        <DialogTrigger asChild>
                            <Button variant="destructive" className="w-full" disabled={!comments || isLoading}>
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <X className="mr-2 h-4 w-4" />}
                                Rejeter le Dossier
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Confirmer le rejet ?</DialogTitle>
                                <DialogDescription>
                                    Le dossier de paiement sera retourné avec vos commentaires. Le processus de paiement sera interrompu jusqu'à ce que les corrections soient apportées.
                                </DialogDescription>
                            </DialogHeader>
                           <div className="space-y-2 py-4">
                                <Label>Date de l'action</Label>
                                <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                                    <PopoverTrigger asChild>
                                        <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")} disabled={isLoading}>
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0">
                                        <Calendar mode="single" selected={actionDate} onSelect={(d) => {if(d) setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} />
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <DialogFooter>
                                <DialogClose asChild><Button variant="outline" disabled={isLoading}>Annuler</Button></DialogClose>
                                <DialogClose asChild>
                                    <Button variant="destructive" onClick={() => handleRejectPayment(actionDate!)} disabled={!actionDate || isLoading}>
                                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                        Confirmer le Rejet
                                    </Button>
                                </DialogClose>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </CardFooter>
            </Card>
        </div>
    );
}
