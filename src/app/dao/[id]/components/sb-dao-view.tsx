
'use client';

import type { Project, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, Download, FileText, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { useAuthStore } from '@/stores/auth-store';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';

interface SbDaoViewProps {
    project: Project;
    user: User;
}

export default function SbDaoView({ project, user }: SbDaoViewProps) {
    const updateProject = useProjectStore((state) => state.updateProject);
    const { allUsers } = useAuthStore();
    const { addNotification } = useNotificationStore();
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();

    const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
    const [comments, setComments] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();

    const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    const isApprovalStage = project.stage === PROJECT_STAGES.CONTRACTING && project.contract?.signedByST && !project.contract.budgetApproved;



    const lastActionDate = useMemo(() => {
        if (project.history.length === 0) return new Date();
        const dates = project.history
            .map(h => new Date(h.actionDate ?? h.timestamp))
            .sort((a, b) => b.getTime() - a.getTime());
        return dates[0];
    }, [project.history]);

    const handleApprove = async (submissionDate: Date) => {
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                contract: { ...project.contract!, budgetApproved: true },
                history: [
                    { id: `hist-${Date.now()}`, timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: 'Engagement budgétaire approuvé', stage: project.stage },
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
                    message: `Le budget pour "${project.name}" a été approuvé.`,
                });
            }

            toast({ title: 'Approuvé!', description: "L'engagement budgétaire pour ce marché a été approuvé." });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: "Une erreur est survenue lors de l'approbation." });
        } finally {
            setIsLoading(false);
        }
    };

    const handleReject = async (submissionDate: Date) => {
        if (!comments) {
            toast({ variant: 'destructive', title: 'Erreur', description: 'Les commentaires sont obligatoires pour un rejet.' });
            return;
        }
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                contract: { ...project.contract!, budgetApproved: false, budgetRejectionReason: comments },
                history: [
                    { id: `hist-${Date.now()}`, timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: 'Engagement budgétaire rejeté', details: comments, stage: project.stage },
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
                    message: `Le budget pour "${project.name}" a été rejeté.`,
                });
            }

            toast({ title: 'Rejeté', description: "L'engagement budgétaire a été rejeté et les raisons ont été enregistrées." });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Erreur', description: "Une erreur est survenue lors du rejet." });
        } finally {
            setIsLoading(false);
        }
    };

    if (!isApprovalStage) {
        return (
            <Card>
                <CardHeader><CardTitle>Accès non requis</CardTitle></CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Votre intervention n'est pas requise à ce stade du projet.</p>
                </CardContent>
            </Card>
        );
    }

    const projectDirectionAbbr = directionAbbrMap.get(project.directionId) || project.directionId;
    const projectDivisionAbbr = divisionAbbrMap.get(project.divisionId) || project.divisionId;
    const pmDirectionAbbr = projectMaster ? directionAbbrMap.get(projectMaster.directionId) : '';
    const pmDivisionAbbr = projectMaster ? divisionAbbrMap.get(projectMaster.divisionId) : '';

    const awardedBid = project.bids?.find(b => b.id === project.awardedBidId);

    return (
        <div className="grid md:grid-cols-3 gap-6">
            <Card className="md:col-span-2">
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <FileText className="w-8 h-8 text-primary" />
                        <div>
                            <CardTitle>Récapitulatif du Marché à Engager</CardTitle>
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
                                <p>N/A</p>
                            )}
                        </div>
                        <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Direction & Division</p>
                            <p>{projectDirectionAbbr} &gt; {projectDivisionAbbr}</p>
                        </div>
                        <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Montant à Engager</p>
                            <p className="font-semibold text-lg">{awardedBid?.amount?.toLocaleString('fr-FR') ?? 'N/A'} MAD</p>
                        </div>
                        <div className="space-y-1">
                            <p className="font-medium text-muted-foreground">Attributaire</p>
                            <p className="font-semibold">{awardedBid?.companyName || 'N/A'}</p>
                        </div>
                    </div>

                    {project.bids && project.bids.length > 0 && (
                        <div>
                            <h4 className="font-medium text-sm text-muted-foreground mb-2">Soumissionnaires</h4>
                            <div className="border rounded-md">
                                <Table>
                                    <TableBody>
                                        {project.bids.map(bid => (
                                            <TableRow key={bid.id}>
                                                <TableCell className="font-medium">{bid.companyName || 'N/A'}</TableCell>
                                                <TableCell className="text-right">
                                                    <Button variant="ghost" size="sm" asChild>
                                                        <a href={bid.documents?.[0]?.url} target="_blank" rel="noopener noreferrer">
                                                            <Download className="mr-2 h-4 w-4" />
                                                            Voir l'offre
                                                        </a>
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}
                    {(() => {
                        const canEdit = isApprovalStage; // SB admin: download only
                        return <EditableDaoDocuments project={project} user={user} canEdit={canEdit} title="Documents du DAO" />
                    })()}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Votre Décision</CardTitle>
                    <CardDescription>Approuvez l'engagement budgétaire ou rejetez-le.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="comments">Commentaires/Remarques (en cas de rejet)</Label>
                        <Textarea
                            id="comments"
                            placeholder="Raison du rejet... (obligatoire)"
                            value={comments}
                            onChange={e => setComments(e.target.value)}
                            disabled={isLoading}
                        />
                    </div>
                </CardContent>
                <CardFooter className="flex flex-col gap-2">
                    <ActionDialogWithDate
                        triggerButton={
                            <Button className="w-full bg-green-600 hover:bg-green-700" loading={isLoading}>
                                <Check className="mr-2 h-4 w-4" />
                                Approuver l'Engagement
                            </Button>
                        }
                        title="Confirmer l'approbation ?"
                        description="Vous êtes sur le point d'approuver l'engagement budgétaire pour ce marché. Cette action permettra de poursuivre le processus de contractualisation."
                        onConfirm={handleApprove}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                    />
                    <ActionDialogWithDate
                        triggerButton={
                            <Button variant="destructive" className="w-full" disabled={!comments} loading={isLoading}>
                                <X className="mr-2 h-4 w-4" />
                                Rejeter
                            </Button>
                        }
                        title="Confirmer le rejet ?"
                        description="L'engagement budgétaire sera rejeté avec vos commentaires. Le projet sera bloqué à ce stade jusqu'à résolution."
                        onConfirm={handleReject}
                        lastActionDate={lastActionDate}
                        isLoading={isLoading}
                        confirmButtonVariant="destructive"
                        confirmButtonText="Confirmer le Rejet"
                    />
                </CardFooter>
            </Card>
        </div>
    );
}


