
'use client';

import type { Project, User } from '@/lib/types';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, FileText, Landmark, X, MessageSquare, AlertCircle } from 'lucide-react';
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
import { formatDateTime, toApiDate } from '@/lib/formatDateTime';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { HistoryLog } from '@/components/shared/history-log';
import { DaoDetails } from './dao-details';
import { ProvisionalTimeline } from './provisional-timeline';
import { hasUserPermission } from '@/lib/user-permissions';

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
    const [activeTab, setActiveTab] = useState("actions");
    const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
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
                    { timestamp: new Date(), actionDate: toApiDate(submissionDate), userId: user.id, action: HISTORY_ACTIONS.PAYMENT_VALIDATED_TP, stage: project.stage },
                ]
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id!,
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
                    { timestamp: new Date(), actionDate: toApiDate(submissionDate), userId: user.id, action: HISTORY_ACTIONS.PAYMENT_REJECTED_TP, details: comments, stage: project.stage },
                ]
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id!,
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
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className={`grid w-full grid-cols-2 ${canViewHistory ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
                <TabsTrigger value="actions">Actions Contextuelles</TabsTrigger>
                <TabsTrigger value="dao">Détails de l'Appel d'Offres</TabsTrigger>
                <TabsTrigger value="timeline">Échéancier</TabsTrigger>
                {canViewHistory && <TabsTrigger value="history">Historique</TabsTrigger>}
            </TabsList>

            <TabsContent value="actions">
                {!isPaymentStage ? (
                    <Card>
                        <CardHeader><CardTitle>Accès non requis</CardTitle></CardHeader>
                        <CardContent>
                            <p className="text-muted-foreground">Votre intervention n'est pas requise à ce stade du projet.</p>
                        </CardContent>
                    </Card>
                ) : (
                    <div className="grid md:grid-cols-2 gap-6">
                        <Card>
                            <CardHeader>
                                <CardTitle>Dossier de Paiement</CardTitle>
                                <CardDescription>Détails du paiement à valider.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    <div className="space-y-1">
                                        <p className="font-medium text-muted-foreground">Projet</p>
                                        <p className="font-semibold">{project.name}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="font-medium text-muted-foreground">Attributaire</p>
                                        <p className="font-semibold">{awardedBid?.companyName || 'N/A'}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="font-medium text-muted-foreground">Montant à payer</p>
                                        <p className="font-semibold text-lg">{awardedBid?.amount?.toLocaleString('fr-FR') ?? 'N/A'} MAD</p>
                                    </div>

                                    <div className="flex flex-col gap-2 pt-2">
                                        <Button variant="outline" className="w-full justify-start" asChild>
                                            <a href={project.payment?.paymentFileUrl} target="_blank" rel="noopener noreferrer">
                                                <FileText className="mr-2 h-4 w-4" />
                                                Voir le dossier de paiement
                                            </a>
                                        </Button>
                                        <Button variant="outline" className="w-full justify-start" asChild>
                                            <a href={project.payment?.paymentOrderUrl} target="_blank" rel="noopener noreferrer">
                                                <FileText className="mr-2 h-4 w-4" />
                                                Voir l'ordre de paiement
                                            </a>
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <div className="space-y-6">
                            <Card className="border-blue-200 bg-blue-50/50">
                                <CardContent className="pt-6">
                                    <div className="flex items-start gap-4">
                                        <div className="p-2 bg-blue-100 rounded-full">
                                            <FileText className="h-5 w-5 text-blue-600" />
                                        </div>
                                        <div className="flex-1">
                                            <h4 className="font-semibold text-blue-900">Gestion des Documents</h4>
                                            <p className="text-sm text-blue-700 mt-1">Vous pouvez consulter ou ajouter des documents (preuve de paiement, etc.).</p>
                                        </div>
                                        <Button variant="outline" className="border-blue-300 text-blue-700 hover:bg-blue-100 hover:text-blue-800" onClick={() => setActiveTab('dao')}>
                                            Gérer les documents
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="overflow-hidden shadow-lg bg-card/50 backdrop-blur-sm">
                                <CardHeader className="pb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-primary/10 rounded-lg">
                                            <MessageSquare className="h-5 w-5 text-primary" />
                                        </div>
                                        <div className="space-y-1">
                                            <CardTitle className="text-xl font-bold">Votre Décision</CardTitle>
                                            <CardDescription>Approuvez le paiement ou rejetez le dossier.</CardDescription>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="comments" className="text-sm font-semibold flex items-center justify-between">
                                            <span>Raison du Rejet (si applicable)</span>
                                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold bg-muted px-1.5 py-0.5 rounded">
                                                Obligatoire pour le rejet
                                            </span>
                                        </Label>
                                        <Textarea
                                            id="comments"
                                            placeholder="Expliquez la raison du rejet... Vos remarques seront transmises au Service Marché."
                                            className="min-h-[120px] resize-none transition-all focus:ring-4 focus:ring-primary/10 border-muted-foreground/20"
                                            value={comments}
                                            onChange={(e) => setComments(e.target.value)}
                                            disabled={isLoading}
                                        />
                                        {!comments && (
                                            <div className="flex items-center gap-1.5 text-xs text-amber-600 font-medium">
                                                <AlertCircle className="h-3.5 w-3.5" />
                                                <span>Saisissez un commentaire pour rejeter le dossier</span>
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                                <CardFooter className="flex flex-row gap-4 pt-6 bg-secondary/5 border-t">
                                    <ActionDialogWithDate
                                        triggerButton={
                                            <Button className="flex-1 h-11 font-bold shadow-sm" variant="success" loading={isLoading}>
                                                <Check className="mr-2 h-5 w-5" />
                                                Valider et Signer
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
                                            <Button variant="destructive" className="flex-1 h-11 font-bold shadow-sm" disabled={!comments} loading={isLoading}>
                                                <X className="mr-2 h-5 w-5" />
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
                    </div>
                )}
            </TabsContent>

            <TabsContent value="dao">
                <DaoDetails project={project} user={user} canEditDocuments={isPaymentStage} />
            </TabsContent>

            <TabsContent value="timeline">
                <ProvisionalTimeline project={project} />
            </TabsContent>

            {canViewHistory && (
                <TabsContent value="history">
                    <HistoryLog history={project.history} markets={project.markets} />
                </TabsContent>
            )}
        </Tabs >
    );
}

