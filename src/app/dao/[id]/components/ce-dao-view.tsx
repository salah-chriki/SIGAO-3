
'use client';

import type { Project, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, FileText, X, Trophy } from 'lucide-react';
import { useState, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { useAuthStore } from '@/stores/auth-store';


interface CeDaoViewProps {
    project: Project;
    user: User;
}

export default function CeDaoView({ project, user }: CeDaoViewProps) {
    const { projects: allProjects, updateProject } = useProjectStore();

    const { addNotification } = useNotificationStore();
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();

    const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
    const awardedBid = project.bids?.find(b => b.id === project.awardedBidId);
    const [comments, setComments] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();

    const isValidationCeStage = project.stage === PROJECT_STAGES.VALIDATION_CE;

    const lastActionDate = useMemo(() => {
        if (project.history.length === 0) return new Date();
        const dates = project.history
            .map(h => new Date(h.actionDate ?? h.timestamp))
            .sort((a, b) => b.getTime() - a.getTime());
        return dates[0];
    }, [project.history]);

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

            await addNotification({
                userRole: 'SM',
                directionId: project.directionId,
                divisionId: project.divisionId,
                actorId: user.id,
                projectId: project.id,
                projectName: project.name,
                message: `Le DAO "${project.name}" a été validé et est prêt pour publication.`,
            });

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

            await addNotification({
                userRole: 'SM',
                directionId: project.directionId,
                divisionId: project.divisionId,
                actorId: user.id,
                projectId: project.id,
                projectName: project.name,
                message: `La CE demande des révisions pour le DAO "${project.name}".`,
            });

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


    if (!isValidationCeStage) {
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
                    <CardTitle>Récapitulatif du DAO à évaluer</CardTitle>
                    <CardDescription>Récapitulatif des informations du DAO.</CardDescription>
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
                                    <DialogContent className="sm:max-w-xl">
                                        <DialogHeader>
                                            <DialogTitle>{projectMaster.title}</DialogTitle>
                                            <DialogDescription>
                                                Détails du projet : {projectMaster.identifier}
                                            </DialogDescription>
                                        </DialogHeader>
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
                        <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Attributaire</p>
                            {awardedBid ? (
                                <Dialog>
                                    <DialogTrigger asChild>
                                        <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-normal leading-tight">
                                            <Trophy className="w-4 h-4 text-yellow-500 mr-2" />
                                            <span className="font-semibold">{awardedBid.companyName || 'N/A'}</span>
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent>
                                        <DialogHeader>
                                            <DialogTitle>Détails de l'Attributaire</DialogTitle>
                                            <DialogDescription>{awardedBid.companyName || 'N/A'}</DialogDescription>
                                        </DialogHeader>
                                        <div className="grid gap-4 py-4 text-sm">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Identifiant Fiscal</p>
                                                    <p>{awardedBid.taxId || 'N/A'}</p>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Date de Soumission</p>
                                                    <p>{format(new Date(awardedBid.submissionDate), 'd MMMM yyyy', { locale: fr })}</p>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Montant de l'Offre</p>
                                                    <p className="font-semibold">{typeof awardedBid.amount === 'number' ? `${awardedBid.amount.toLocaleString('fr-FR')} MAD` : 'N/A'}</p>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Délai d'Exécution</p>
                                                    <p>{awardedBid.executionTimeframe || 'N/A'}</p>
                                                </div>
                                            </div>
                                            {awardedBid.observations && (
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Observations</p>
                                                    <p className="text-muted-foreground">{awardedBid.observations || 'N/A'}</p>
                                                </div>
                                            )}
                                        </div>
                                    </DialogContent>
                                </Dialog>
                            ) : (
                                <p>N/A</p>
                            )}
                        </div>
                    </div>
                    <div>
                        <h4 className="text-sm font-medium text-muted-foreground">Description</h4>
                        <p className="text-sm">{project.dao.description}</p>
                    </div>
                    {(() => {
                        const canEdit = isValidationCeStage; // CE can only view/download
                        return <EditableDaoDocuments project={project} user={user} canEdit={canEdit} />;
                    })()}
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
                    <ActionDialogWithDate
                        triggerButton={
                            <Button className="w-full" variant="success" loading={isLoading}>
                                <Check className="mr-2 h-4 w-4" />
                                Valider le DAO
                            </Button>
                        }
                        title="Confirmer la validation ?"
                        description="Le DAO sera officiellement validé et transmis au Service Marché pour publication. Une référence unique lui sera assignée. Cette action est irréversible."
                        onConfirm={handleValidate}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                    />

                    <ActionDialogWithDate
                        triggerButton={
                            <Button variant="destructive" className="w-full" disabled={!comments} loading={isLoading}>
                                <X className="mr-2 h-4 w-4" />
                                Demander des Révisions
                            </Button>
                        }
                        title="Demander des révisions ?"
                        description="Le projet sera retourné au Service Marché avec vos commentaires. Assurez-vous que vos remarques sont claires et complètes."
                        onConfirm={handleRequestRevisions}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                        confirmButtonVariant="destructive"
                    />
                </CardFooter>
            </Card>
        </div>
    );
}


