
'use client';

import type { Project, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, FileText, Landmark, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useProjectStore } from '@/stores/project-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { LotsList } from './lots-list';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { useAuthStore } from '@/stores/auth-store';
import { formatDateTime } from '@/lib/formatDateTime';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { HistoryLog } from '@/components/shared/history-log';

interface TpDaoViewProps {
    project: Project;
    user: User;
}

export default function TpDaoView({ project, user }: TpDaoViewProps) {
    const updateProject = useProjectStore((state) => state.updateProject);
    const { addNotification } = useNotificationStore();
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();

    const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
    const [comments, setComments] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();
    const { handleApiError, showSuccess } = useErrorHandler();

    const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    const isPaymentStage = project.payment?.status === 'En examen TP';
    // Get awarded bids from lots (new architecture)
    const awardedBids = useMemo(() => {
        return project.dao.lots
            .filter(lot => lot.awardedBidId)
            .map(lot => lot.bids?.find(b => b.id === lot.awardedBidId))
            .filter(Boolean);
    }, [project.dao.lots]);
    const awardedBid = awardedBids[0]; // For backwards compatibility

    const lastActionDate = useMemo(() => {
        if (project.history.length === 0) return new Date();
        const dates = project.history
            .map(h => new Date(h.actionDate ?? h.timestamp))
            .sort((a, b) => b.getTime() - a.getTime());
        return dates[0];
    }, [project.history]);

    const handleApprovePayment = async (submissionDate: Date) => {
        if (!project.payment) return;
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                payment: { ...project.payment, status: 'Payé' },
                history: [
                    { timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: 'Paiement validé et signé', stage: project.stage },
                ]
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `Le paiement pour "${project.name}" a été effectué.`,
            });

            showSuccess('Approuvé!', "Le paiement pour ce projet a été approuvé et signé.");
        } catch (error) {
            handleApiError(error, 'approbation du paiement');
        } finally {
            setIsLoading(false);
        }
    };

    const handleRejectPayment = async (submissionDate: Date) => {
        if (!comments) {
            const errorDetails = handleApiError(new Error('La raison du rejet est obligatoire.'), 'validation de formulaire');
            toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
            return;
        }
        if (!project.payment) return;
        setIsLoading(true);
        try {
            const updatedProject: Project = {
                ...project,
                payment: { ...project.payment, status: 'Rejeté par TP', tpRemarks: comments },
                history: [
                    { timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: 'Dossier de paiement rejeté', details: comments, stage: project.stage },
                ]
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `Le dossier de paiement pour "${project.name}" a été rejeté par le Trésorier Payeur.`,
            });

            showSuccess('Rejeté!', "Le dossier de paiement a été rejeté et retourné.");
        } catch (error) {
            handleApiError(error, 'rejet du dossier de paiement');
        } finally {
            setIsLoading(false);
        }
    };

    const pmDirectionAbbr = projectMaster ? directionAbbrMap.get(projectMaster.directionId) : '';
    const pmDivisionAbbr = projectMaster ? divisionAbbrMap.get(projectMaster.divisionId) : '';

    return (
        <Tabs defaultValue="action" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="action">Action & Détails</TabsTrigger>
                <TabsTrigger value="history">Historique</TabsTrigger>
            </TabsList>

            <TabsContent value="action">
                {!isPaymentStage ? (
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
                                                    <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-bold leading-tight min-w-0 max-w-full" title={projectMaster.title}>
                                                        <span className="truncate block">{projectMaster.title}</span>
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
                                                                <p>{formatDateTime(projectMaster.expectedLaunchDate, 'd MMMM yyyy')}</p>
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

                                {/* Lots Section */}
                                <LotsList lots={project.dao.lots} />

                                <div className="space-y-4">
                                    <div className="flex flex-wrap gap-4">
                                        <Button variant="outline" asChild>
                                            <a href={project.payment?.paymentFileUrl} target="_blank"><FileText className="mr-2 h-4 w-4" />Voir le dossier de paiement</a>
                                        </Button>
                                        <Button variant="outline" asChild>
                                            <a href={project.payment?.paymentOrderUrl} target="_blank"><FileText className="mr-2 h-4 w-4" />Voir le ordre de paiement</a>
                                        </Button>
                                    </div>
                                    {(() => {
                                        const canEdit = isPaymentStage; // TP: download only
                                        return <EditableDaoDocuments project={project} user={user} canEdit={canEdit} title="Documents de référence du DAO" />
                                    })()}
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
                                <ActionDialogWithDate
                                    triggerButton={
                                        <Button className="w-full bg-green-600 hover:bg-green-700" loading={isLoading}>
                                            <Check className="mr-2 h-4 w-4" />
                                            Valider et Signer le Paiement
                                        </Button>
                                    }
                                    title="Confirmer le paiement ?"
                                    description="Cette action est finale. Le paiement sera effectué et le projet sera considéré comme payé. Les fonds seront transférés au prestataire."
                                    onConfirm={handleApprovePayment}
                                    lastActionDate={lastActionDate}
                                    isLoading={isLoading}
                                    confirmButtonText="Valider et Payer"
                                />
                                <ActionDialogWithDate
                                    triggerButton={
                                        <Button variant="destructive" className="w-full" disabled={!comments} loading={isLoading}>
                                            <X className="mr-2 h-4 w-4" />
                                            Rejeter le Dossier
                                        </Button>
                                    }
                                    title="Confirmer le rejet ?"
                                    description="Le dossier de paiement sera retourné avec vos commentaires. Le processus de paiement sera interrompu jusqu'à ce que les corrections soient apportées."
                                    onConfirm={handleRejectPayment}
                                    lastActionDate={lastActionDate}
                                    isLoading={isLoading}
                                    confirmButtonVariant="destructive"
                                    confirmButtonText="Confirmer le Rejet"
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

