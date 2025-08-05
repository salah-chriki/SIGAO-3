
'use client';

import type { Project, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, FileText, X, CalendarIcon, Loader2 } from 'lucide-react';
import { useState, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useProjectStore } from '@/stores/project-store';
import { useUserStore } from '@/stores/user-store';
import { useNotificationStore } from '@/stores/notification-store';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn, completePreviousStage } from '@/lib/utils';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';


interface CeDaoViewProps {
  project: Project;
  user: User;
}

export default function CeDaoView({ project, user }: CeDaoViewProps) {
    const { projects: allProjects, updateProject } = useProjectStore();
    const { allUsers } = useUserStore();
    const { addNotification } = useNotificationStore();
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();
    
    const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
    const [comments, setComments] = useState('');
    const [actionDate, setActionDate] = useState<Date | undefined>();
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();
    
    const isValidationStage = project.stage === PROJECT_STAGES.VALIDATION_CE;
    
    const lastActionDate = useMemo(() => {
        if (project.history.length === 0) return new Date();
        const dates = project.history
            .map(h => new Date(h.actionDate ?? h.timestamp))
            .sort((a, b) => b.getTime() - a.getTime());
        return dates[0];
    }, [project.history]);

    const handleDialogOpen = (open: boolean) => {
        if (!open) return;
        const today = new Date();
        const defaultDate = lastActionDate > today ? lastActionDate : today;
        setActionDate(defaultDate);
    };

    const handleValidate = async (submissionDate: Date) => {
        setIsLoading(true);
        try {
            const directionAbbr = directionAbbrMap.get(project.directionId) || 'DIR';
            const year = new Date().getFullYear();

            const projectsWithRefForYearAndDirection = allProjects.filter(
                p => p.dao.reference?.startsWith(`DAO-`) && p.dao.reference.includes(`-${directionAbbr}-${year}`)
            );

            const orderNumber = projectsWithRefForYearAndDirection.length + 1;
            const paddedOrderNumber = String(orderNumber).padStart(3, '0');
            const newReference = `DAO-${paddedOrderNumber}-${directionAbbr}-${year}`;

            const updatedProject: Project = {
                ...project,
                stage: PROJECT_STAGES.READY_FOR_PUBLICATION,
                dao: {
                    ...project.dao,
                    reference: newReference,
                },
                history: [
                    { id: `hist-${Date.now()}`, timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: `${HISTORY_ACTIONS.DAO_VALIDATED_CE} Référence assignée: ${newReference}`, stage: PROJECT_STAGES.READY_FOR_PUBLICATION },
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
                    message: `Le DAO "${project.name}" a été validé et est prêt pour publication.`,
                });
            }

            toast({ title: 'Validé!', description: "Le DAO a été validé et transmis au Service Marché pour publication." });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: 'Une erreur est survenue lors de la validation.' });
        } finally {
            setIsLoading(false);
        }
    };

    const handleRequestRevisions = async (submissionDate: Date) => {
        if (!comments) {
            toast({ variant: 'destructive', title: 'Erreur', description: 'Les commentaires sont obligatoires pour une demande de révision.' });
            return;
        }
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                stage: PROJECT_STAGES.VALIDATION_SM,
                dao: {
                    ...project.dao,
                    revisions: [...(project.dao.revisions || []), { from: user.role, comments, date: new Date() }]
                },
                history: [
                    { id: `hist-${Date.now()}`, timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: HISTORY_ACTIONS.DAO_REVISION_REQUEST_CE, details: comments, stage: PROJECT_STAGES.VALIDATION_SM },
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
                    message: `La CE demande des révisions pour le DAO "${project.name}".`,
                });
            }

            toast({ title: 'Révisions Demandées', description: "Le projet a été retourné au Service Marché pour traitement." });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: 'Une erreur est survenue lors de la demande de révision.' });
        } finally {
            setIsLoading(false);
        }
    };
    
    const projectDirectionName = directionAbbrMap.get(project.directionId) || project.directionId;
    const projectDivisionName = divisionAbbrMap.get(project.divisionId) || project.divisionId;
    const pmDirectionName = projectMaster ? directionAbbrMap.get(projectMaster.directionId) : '';
    const pmDivisionName = projectMaster ? divisionAbbrMap.get(projectMaster.divisionId) : '';


    if (!isValidationStage) {
        return (
             <Card>
                <CardHeader><CardTitle>Accès non requis</CardTitle></CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Votre intervention n'est pas requise à ce stade du projet.</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="grid md:grid-cols-3 gap-6">
            <Card className="md:col-span-2">
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <FileText className="w-8 h-8 text-primary" />
                        <div>
                            <CardTitle>Récapitulatif du DAO à évaluer</CardTitle>
                            <CardDescription>{project.name}</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6">
                   <div className="grid md:grid-cols-2 gap-4 text-sm">
                        <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Projet Associé</p>
                            {projectMaster ? (
                                <Dialog>
                                    <DialogTrigger asChild>
                                        <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-normal leading-tight">
                                            {projectMaster.title}
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent>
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
                                                    <p>{pmDirectionName}</p>
                                                </div>
                                                 <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Division</p>
                                                    <p>{pmDivisionName}</p>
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
                                <p>N/A</p>
                            )}
                        </div>
                        <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Direction & Division</p>
                            <p>{projectDirectionName} &gt; {projectDivisionName}</p>
                        </div>
                        <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Budget Estimé</p>
                            <p className="font-semibold">{project.dao.estimatedBudget.toLocaleString('fr-FR')} MAD</p>
                        </div>
                        {project.dao.expectedLaunchDate && (
                        <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Date de lancement prévue</p>
                            <p className="font-semibold">{format(new Date(project.dao.expectedLaunchDate), 'd MMMM yyyy', { locale: fr })}</p>
                        </div>
                        )}
                    </div>
                    <div>
                        <h4 className="text-sm font-medium text-muted-foreground">Description</h4>
                        <p className="text-sm">{project.dao.description}</p>
                    </div>
                    
                    <DaoDocumentList documents={project.dao.documents || []} title="Documents à examiner" />
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Votre Décision</CardTitle>
                    <CardDescription>Validez le DAO ou demandez des révisions.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="comments">Commentaires/Remarques</Label>
                        <Textarea 
                            id="comments" 
                            placeholder="Laissez vos commentaires ici en cas de demande de révision... (obligatoire)"
                            value={comments}
                            onChange={e => setComments(e.target.value)}
                            disabled={isLoading}
                        />
                    </div>
                </CardContent>
                <CardFooter className="flex flex-col gap-2">
                    <Dialog onOpenChange={handleDialogOpen}>
                        <DialogTrigger asChild>
                            <Button className="w-full" variant="success" disabled={isLoading}>
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                                Valider le DAO
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Confirmer la validation ?</DialogTitle>
                                <DialogDescription>
                                    Le DAO sera officiellement validé et transmis au Service Marché pour publication. Une référence unique lui sera assignée. Cette action est irréversible.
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
                                        <Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} />
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <DialogFooter>
                                <DialogClose asChild><Button variant="outline" disabled={isLoading}>Annuler</Button></DialogClose>
                                <DialogClose asChild>
                                    <Button onClick={() => handleValidate(actionDate!)} disabled={!actionDate || isLoading}>
                                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                        Confirmer
                                    </Button>
                                </DialogClose>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>

                    <Dialog onOpenChange={handleDialogOpen}>
                        <DialogTrigger asChild>
                             <Button variant="destructive" className="w-full" disabled={!comments || isLoading}>
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <X className="mr-2 h-4 w-4" />}
                                Demander des Révisions
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Demander des révisions ?</DialogTitle>
                                <DialogDescription>
                                    Le projet sera retourné au Service Marché avec vos commentaires. Assurez-vous que vos remarques sont claires et complètes.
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
                                        <Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} />
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <DialogFooter>
                                <DialogClose asChild><Button variant="outline" disabled={isLoading}>Annuler</Button></DialogClose>
                                <DialogClose asChild>
                                    <Button variant="destructive" onClick={() => handleRequestRevisions(actionDate!)} disabled={!actionDate || isLoading}>
                                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                        Confirmer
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
