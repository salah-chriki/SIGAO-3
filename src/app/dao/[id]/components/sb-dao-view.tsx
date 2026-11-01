
'use client';

import type { Project, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, Download, FileText, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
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
import { LotsList } from './lots-list';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { useAuthStore } from '@/stores/auth-store';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { formatDateTime, toApiDate } from '@/lib/formatDateTime';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { HistoryLog } from '@/components/shared/history-log';
import { DaoDetails } from './dao-details';
import { ProvisionalTimeline } from './provisional-timeline';
import { hasUserPermission } from '@/lib/user-permissions';

interface SbDaoViewProps {
    project: Project;
    user: User;
}

export default function SbDaoView({ project, user }: SbDaoViewProps) {
    const { updateProject } = useProjectStore();
    const { addNotification } = useNotificationStore();
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();
    const { allUsers } = useAuthStore();

    const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
    const [comments, setComments] = useState('');
    const [sbComments, setSbComments] = useState('');
    const [activeTab, setActiveTab] = useState("actions");
    const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();
    const { handleApiError, showSuccess } = useErrorHandler();

    const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    // Get markets that need SB budget approval (ST signed, not yet budget approved)
    const pendingBudgetMarkets = project.markets?.filter(
        m => m.stage === PROJECT_STAGES.CONTRACTING && m.contract?.signedByST && !m.contract.budgetApproved
    ) || [];
    const isApprovalStage = pendingBudgetMarkets.length > 0;

    // SB estimation validation step (Préparation phase, after CE validation)
    const isEstimationStage = project.stage === PROJECT_STAGES.VALIDATION_ESTIMATION_SB;

    const lastActionDate = useMemo(() => {
        if (project.history.length === 0) return new Date();
        const dates = project.history
            .map(h => new Date(h.actionDate ?? h.timestamp))
            .sort((a, b) => b.getTime() - a.getTime());
        return dates[0];
    }, [project.history]);

    const handleApprove = async (submissionDate: Date, marketId: string) => {
        const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
        if (!targetMarket?.contract) return;

        setIsLoading(true);
        try {
            // Update the specific market's contract
            const updatedMarkets = project.markets!.map(m => {
                if (m.id === marketId || m.reference === marketId) {
                    return {
                        ...m,
                        contract: { ...m.contract!, budgetApproved: true }
                    };
                }
                return m;
            });

            const updatedProject: Project = {
                ...project,
                markets: updatedMarkets,
                history: [
                    { timestamp: new Date(), actionDate: toApiDate(submissionDate), userId: user.id, action: HISTORY_ACTIONS.BUDGET_APPROVED, stage: targetMarket.stage, marketId: targetMarket.id },
                ]
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `Le budget pour le marché "${targetMarket.reference}" a été approuvé.`,
            });

            showSuccess('Approuvé!', `L'engagement budgétaire pour ${targetMarket.reference} a été approuvé.`);
        } catch (error) {
            handleApiError(error, 'approbation de l\'engagement budgétaire');
        } finally {
            setIsLoading(false);
        }
    };

    const handleReject = async (submissionDate: Date, marketId: string) => {
        if (!comments) {
            const errorDetails = handleApiError(new Error('Les commentaires sont obligatoires pour un rejet.'), 'validation de formulaire');
            toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
            return;
        }

        const targetMarket = project.markets?.find(m => m.id === marketId || m.reference === marketId);
        if (!targetMarket?.contract) return;

        setIsLoading(true);
        try {
            // Update the specific market's contract
            const updatedMarkets = project.markets!.map(m => {
                if (m.id === marketId || m.reference === marketId) {
                    return {
                        ...m,
                        contract: { ...m.contract!, budgetApproved: false, budgetRejectionReason: comments }
                    };
                }
                return m;
            });

            const updatedProject: Project = {
                ...project,
                markets: updatedMarkets,
                history: [
                    { timestamp: new Date(), actionDate: toApiDate(submissionDate), userId: user.id, action: HISTORY_ACTIONS.BUDGET_REJECTED, details: comments, stage: targetMarket.stage, marketId: targetMarket.id },
                ]
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `Le budget pour le marché "${targetMarket.reference}" a été rejeté.`,
            });

            showSuccess('Rejeté', `L'engagement budgétaire pour ${targetMarket.reference} a été rejeté.`);
        } catch (error) {
            handleApiError(error, 'rejet de l\'engagement budgétaire');
        } finally {
            setIsLoading(false);
        }
    };

    const handleValidateEstimation = async (submissionDate: Date) => {
        setIsLoading(true);
        try {
            // Mark the latest untreated revision as treated (sorted by date)
            const updatedRevisions = [...(project.dao.revisions || [])];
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
                        actionDate: toApiDate(submissionDate),
                        userId: user.id,
                        action: HISTORY_ACTIONS.DAO_ESTIMATION_VALIDATED_SB,
                        details: comments || undefined,
                        stage: PROJECT_STAGES.READY_FOR_PUBLICATION,
                    },
                ],
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `L'estimation de l'appel d'offres "${project.name}" a été validée par le SB. Prêt pour publication.`,
            });

            showSuccess('Validé!', "L'estimation a été validée. L'appel d'offres est transmis au SM pour publication.");
        } catch (error) {
            handleApiError(error, 'validation de l\'estimation');
        } finally {
            setIsLoading(false);
        }
    };

    const handleRejectEstimation = async (submissionDate: Date) => {
        if (!comments) {
            const errorDetails = handleApiError(new Error('Les commentaires sont obligatoires pour un rejet.'), 'validation de formulaire');
            toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
            return;
        }
        setIsLoading(true);
        try {
            // Advisory reject: the DAO still moves to the SM for publication. The SB's
            // objection is recorded via a history entry + a revision note, so the SM
            // can see it (in the publication banner) and decide whether to proceed anyway.
            const updatedProject: Project = {
                ...project,
                dao: {
                    ...project.dao,
                    stage: PROJECT_STAGES.READY_FOR_PUBLICATION,
                    revisions: [...(project.dao.revisions || []), { userId: user.id, from: 'SB' as const, comment: comments, date: new Date(), treated: false }],
                },
                history: [
                    {
                        timestamp: new Date(),
                        actionDate: toApiDate(submissionDate),
                        userId: user.id,
                        action: HISTORY_ACTIONS.DAO_ESTIMATION_REJECTED_SB,
                        details: comments,
                        stage: PROJECT_STAGES.READY_FOR_PUBLICATION,
                    },
                ],
            };
            await updateProject(updatedProject);

            await addNotification({
                userRole: 'SM',
                actorId: user.id,
                projectId: project.id,
                message: `Le SB a émis une réserve sur l'estimation de l'appel d'offres "${project.name}". À examiner avant publication.`,
            });

            showSuccess('Réserve enregistrée', "La réserve du SB sur l'estimation a été transmise au SM pour décision.");
        } catch (error) {
            handleApiError(error, 'rejet de l\'estimation');
        } finally {
            setIsLoading(false);
        }
    };

    const handleAddSbComment = async () => {
        if (!sbComments.trim()) {
            toast({ variant: 'destructive', title: 'Erreur', description: 'Veuillez entrer un commentaire.' });
            return;
        }

        setIsLoading(true);
        try {
            // Create a new revision entry for SB comments
            const newRevision = {
                userId: user.id,
                from: 'SB' as const,
                comment: sbComments,
                date: new Date(),
                treated: false
            };

            const updatedProject: Project = {
                ...project,
                dao: {
                    ...project.dao,
                    revisions: [...(project.dao.revisions || []), newRevision]
                },
                history: [
                    ...project.history,
                    {
                        timestamp: new Date(),
                        actionDate: toApiDate(new Date()),
                        userId: user.id,
                        action: HISTORY_ACTIONS.SB_COMMENT_ADDED,
                        details: sbComments,
                        stage: project.stage
                    }
                ]
            };

            await updateProject(updatedProject);
            setSbComments(''); // Clear the comment input
            showSuccess('Succès', 'Votre commentaire a été ajouté.');
        } catch (error) {
            handleApiError(error, 'ajout de commentaire SB');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className={`grid w-full grid-cols-2 ${canViewHistory ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
                <TabsTrigger value="actions">Actions Contextuelles</TabsTrigger>
                <TabsTrigger value="dao">Détails de l'appel d'offres</TabsTrigger>
                <TabsTrigger value="timeline">Échéancier</TabsTrigger>
                {canViewHistory && <TabsTrigger value="history">Historique</TabsTrigger>}
            </TabsList>

            <TabsContent value="actions">
                {isEstimationStage ? (
                    <Card className="overflow-hidden shadow-lg bg-card/50 backdrop-blur-sm">
                        <CardHeader className="pb-4">
                            <CardTitle className="text-xl font-bold">Validation de l'Estimation</CardTitle>
                            <CardDescription>Validez l'estimation ou émettez une réserve. Dans les deux cas, l'appel d'offres est transmis au Service Marché, qui décide de la suite.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="bg-blue-50/50 border border-blue-200 rounded-lg p-4 flex items-start gap-4 mb-4">
                                <div className="p-2 bg-blue-100 rounded-full flex-shrink-0">
                                    <FileText className="h-5 w-5 text-blue-600" />
                                </div>
                                <div className="flex-1">
                                    <h4 className="font-semibold text-blue-900 text-sm">Gestion des Documents</h4>
                                    <p className="text-xs text-blue-700 mt-1">Vous pouvez consulter les documents avant de valider l'estimation.</p>
                                </div>
                                <Button size="sm" variant="outline" className="border-blue-300 text-blue-700 hover:bg-blue-100 hover:text-blue-800" onClick={() => setActiveTab('dao')}>
                                    Gérer les documents
                                </Button>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="estimation-comments">Commentaires/Remarques (obligatoire pour une réserve)</Label>
                                <Textarea
                                    id="estimation-comments"
                                    placeholder="Motif de la réserve... Vos remarques seront transmises au Service Marché."
                                    className="min-h-[120px] resize-none"
                                    value={comments}
                                    onChange={e => setComments(e.target.value)}
                                    disabled={isLoading}
                                />
                            </div>
                        </CardContent>
                        <CardFooter className="flex flex-row justify-end gap-4 pt-6 bg-secondary/5 border-t">
                            <ActionDialogWithDate
                                triggerButton={
                                    <Button className="h-11 font-bold shadow-sm" variant="success" loading={isLoading}>
                                        <Check className="mr-2 h-5 w-5" />
                                        Valider l'Estimation
                                    </Button>
                                }
                                title="Confirmer la validation de l'estimation ?"
                                description="L'estimation sera validée et l'appel d'offres transmis au Service Marché pour publication."
                                onConfirm={handleValidateEstimation}
                                lastActionDate={lastActionDate}
                                isLoading={isLoading}
                            />
                            <ActionDialogWithDate
                                triggerButton={
                                    <Button variant="destructive" className="h-11 font-bold shadow-sm" disabled={!comments} loading={isLoading}>
                                        <X className="mr-2 h-5 w-5" />
                                        Émettre une Réserve
                                    </Button>
                                }
                                title="Émettre une réserve sur l'estimation ?"
                                description="Votre réserve et vos commentaires seront transmis au Service Marché, qui décidera de publier ou non l'appel d'offres."
                                onConfirm={handleRejectEstimation}
                                lastActionDate={lastActionDate}
                                isLoading={isLoading}
                                confirmButtonVariant="destructive"
                                confirmButtonText="Confirmer la Réserve"
                            />
                        </CardFooter>
                    </Card>
                ) : !isApprovalStage ? (
                    <Card>
                        <CardHeader><CardTitle>Accès non requis</CardTitle></CardHeader>
                        <CardContent>
                            <p className="text-muted-foreground">Votre intervention n'est pas requise à ce stade du projet.</p>
                        </CardContent>
                    </Card>
                ) : (
                    <Card>
                        <CardHeader>
                            <CardTitle>Marchés en Attente d'Approbation</CardTitle>
                            <CardDescription>{pendingBudgetMarkets.length} marché(s) en attente de votre approbation budgétaire.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="bg-blue-50/50 border border-blue-200 rounded-lg p-4 flex items-start gap-4 mb-4">
                                <div className="p-2 bg-blue-100 rounded-full flex-shrink-0">
                                    <FileText className="h-5 w-5 text-blue-600" />
                                </div>
                                <div className="flex-1">
                                    <h4 className="font-semibold text-blue-900 text-sm">Gestion des Documents</h4>
                                    <p className="text-xs text-blue-700 mt-1">Vous pouvez consulter ou ajouter des documents avant l'approbation.</p>
                                </div>
                                <Button size="sm" variant="outline" className="border-blue-300 text-blue-700 hover:bg-blue-100 hover:text-blue-800" onClick={() => setActiveTab('dao')}>
                                    Gérer les documents
                                </Button>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="comments">Commentaires/Remarques (en cas de rejet)</Label>
                                <Textarea
                                    id="comments"
                                    placeholder="Raison du rejet... (obligatoire pour rejeter)"
                                    value={comments}
                                    onChange={e => setComments(e.target.value)}
                                    disabled={isLoading}
                                />
                            </div>

                            {pendingBudgetMarkets.map(market => {
                                // Fallback to using market.lots if lotIds is not present
                                const marketLots = market.lots || project.dao.lots.filter(lot => (market as any).lotIds?.includes(lot.id!));
                                const awardedCompanies = Array.from(new Set(
                                    marketLots.map(lot => {
                                        const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                                        return bid?.companyName || 'N/A';
                                    })
                                )).join(', ');

                                return (
                                    <div key={market.id || market.reference} className="p-4 border rounded-lg space-y-3">
                                        <div>
                                            <p className="font-medium">{market.reference}</p>
                                            <p className="text-sm text-muted-foreground">
                                                {marketLots.map(l => l.title).join(', ')}
                                            </p>
                                            <p className="text-sm text-muted-foreground">
                                                Attributaire(s): {awardedCompanies}
                                            </p>
                                        </div>
                                        <div className="flex gap-2">
                                            <ActionDialogWithDate
                                                triggerButton={
                                                    <Button size="sm" className="bg-green-600 hover:bg-green-700" loading={isLoading}>
                                                        <Check className="mr-2 h-4 w-4" />
                                                        Approuver
                                                    </Button>
                                                }
                                                title={`Approuver ${market.reference} ?`}
                                                description="Vous êtes sur le point d'approuver l'engagement budgétaire pour ce marché."
                                                onConfirm={(date) => handleApprove(date, market.id || market.reference)}
                                                lastActionDate={lastActionDate}
                                                isLoading={isLoading}
                                            />
                                            <ActionDialogWithDate
                                                triggerButton={
                                                    <Button size="sm" variant="destructive" disabled={!comments} loading={isLoading}>
                                                        <X className="mr-2 h-4 w-4" />
                                                        Rejeter
                                                    </Button>
                                                }
                                                title={`Rejeter ${market.reference} ?`}
                                                description="L'engagement budgétaire sera rejeté avec vos commentaires."
                                                onConfirm={(date) => handleReject(date, market.id || market.reference)}
                                                lastActionDate={lastActionDate}
                                                isLoading={isLoading}
                                                confirmButtonVariant="destructive"
                                                confirmButtonText="Confirmer le Rejet"
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </CardContent>
                    </Card>
                )}
            </TabsContent>

            <TabsContent value="dao">
                <DaoDetails project={project} user={user} canEditDocuments={isApprovalStage || isEstimationStage} />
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