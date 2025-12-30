
'use client';

import type { Project, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, FileText, X } from 'lucide-react';
import { useEffect, useState, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { LotsList } from './lots-list';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { useAuthStore } from '@/stores/auth-store';
import { formatDateTime } from '@/lib/formatDateTime';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { HistoryLog } from '@/components/shared/history-log';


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
    const [comments, setComments] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();
    const { handleApiError, showSuccess, showErrorWithoutTitle } = useErrorHandler();

    const isValidationStage = project.stage === PROJECT_STAGES.VALIDATION_CE;

    const lastActionDate = useMemo(() => {
        if (project.history.length === 0) return new Date();
        const dates = project.history
            .map(h => new Date(h.actionDate ?? h.timestamp))
            .sort((a, b) => b.getTime() - a.getTime());
        return dates[0];
    }, [project.history]);

    // Remove the automatic marking of revisions as treated when displayed
    // This will be handled in the action handlers instead

    const handleValidate = async (submissionDate: Date) => {
        setIsLoading(true);
        try {
            // Mark the latest untreated revision as treated (sorted by date)
            let updatedRevisions = [...(project.dao.revisions || [])];
            const sortedRevisions = [...updatedRevisions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
            const latestUntreated = sortedRevisions.find(r => r.treated === false);
            if (latestUntreated) {
                const indexToUpdate = updatedRevisions.findIndex(r => r.date === latestUntreated.date && r.userId === latestUntreated.userId);
                if (indexToUpdate >= 0) {
                    updatedRevisions[indexToUpdate] = { ...updatedRevisions[indexToUpdate], treated: true };
                }
            }

            const updatedProject: Project = {
                ...project,
                dao: {
                    ...project.dao,
                    stage: PROJECT_STAGES.READY_FOR_PUBLICATION,
                    revisions: updatedRevisions,
                },
                history: [
                    {
                        timestamp: new Date(),
                        actionDate: submissionDate,
                        userId: user.id,
                        action: `${HISTORY_ACTIONS.DAO_VALIDATED_CE}`,
                        details: comments || undefined,
                        stage: PROJECT_STAGES.READY_FOR_PUBLICATION
                    },
                ]
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `Le DAO "${project.name}" a été validé et est prêt pour publication.`,
            });

            showSuccess('Validé!', "Le DAO a été validé et transmis au Service Marché pour publication.");
        } catch (error) {
            handleApiError(error, 'validation du DAO');
        } finally {
            setIsLoading(false);
        }
    };

    const handleRequestRevisions = async (submissionDate: Date) => {
        if (!comments) {
            const errorDetails = handleApiError(new Error('Les commentaires sont obligatoires pour une demande de révision.'), 'validation de formulaire');
            showErrorWithoutTitle(errorDetails.userMessage);
            return;
        }
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                dao: {
                    ...project.dao,
                    stage: PROJECT_STAGES.VALIDATION_SM,
                    revisions: [...(project.dao.revisions || []), { userId: user.id, from: user.role, comment: comments, date: new Date(), treated: false }]
                },
                history: [
                    { timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: HISTORY_ACTIONS.DAO_REVISION_REQUEST_CE, details: comments, stage: PROJECT_STAGES.VALIDATION_SM },
                ]
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `La CE demande des révisions pour le DAO "${project.name}".`,
            });

            showSuccess('Révisions Demandées', "Le projet a été retourné au Service Marché pour traitement.");
        } catch (error) {
            handleApiError(error, 'demande de révisions pour le DAO');
        } finally {
            setIsLoading(false);
        }
    };

    const projectDirectionName = directionAbbrMap.get(project.directionId) || project.directionId;
    const projectDivisionName = divisionAbbrMap.get(project.divisionId) || project.divisionId;
    const pmDirectionName = projectMaster ? directionAbbrMap.get(projectMaster.directionId) : '';
    const pmDivisionName = projectMaster ? divisionAbbrMap.get(projectMaster.divisionId) : '';


    return (
        <Tabs defaultValue="action" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="action">Action & Détails</TabsTrigger>
                <TabsTrigger value="history">Historique</TabsTrigger>
            </TabsList>

            <TabsContent value="action">
                {!isValidationStage ? (
                    <Card>
                        <CardHeader><CardTitle>Accès non requis</CardTitle></CardHeader>
                        <CardContent>
                            <p className="text-muted-foreground">Votre intervention n'est pas requise à ce stade du projet.</p>
                        </CardContent>
                    </Card>
                ) : (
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
                                                    <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-normal leading-tight min-w-0 max-w-full" title={projectMaster.title}>
                                                        <span className="truncate block">{projectMaster.title}</span>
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
                                                                <p>{formatDateTime(projectMaster.expectedLaunchDate, 'd MMMM yyyy')}</p>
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
                                            <p className="font-semibold">{formatDateTime(project.dao.expectedLaunchDate, 'd MMMM yyyy')}</p>
                                        </div>
                                    )}
                                </div>

                                {/* Lots Section */}
                                <LotsList lots={project.dao.lots} />

                                <div>
                                    <h4 className="text-sm font-medium text-muted-foreground">Description</h4>
                                    <p className="text-sm">{project.dao.description}</p>
                                </div>

                                {(() => {
                                    const canEdit = isValidationStage; // CE can only view/download
                                    return <EditableDaoDocuments project={project} user={user} canEdit={canEdit} title="Documents à examiner" />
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
                )}
            </TabsContent>

            <TabsContent value="history">
                <HistoryLog history={project.history} />
            </TabsContent>
        </Tabs>
    );
}


