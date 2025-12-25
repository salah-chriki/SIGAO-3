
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
import { formatDateTime } from '@/lib/formatDateTime';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { HistoryLog } from '@/components/shared/history-log';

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
                    { timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: `Engagement budgétaire approuvé - ${targetMarket.reference}`, stage: targetMarket.stage },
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
                    { timestamp: new Date(), actionDate: submissionDate, userId: user.id, action: `Engagement budgétaire rejeté - ${targetMarket.reference}`, details: comments, stage: targetMarket.stage },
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
                        actionDate: new Date(),
                        userId: user.id,
                        action: 'Commentaire SB ajouté',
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
        <Tabs defaultValue="action" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="action">Action & Détails</TabsTrigger>
                <TabsTrigger value="history">Historique</TabsTrigger>
            </TabsList>

            <TabsContent value="action">
                {!isApprovalStage ? (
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
                                        <CardTitle className="truncate">Récapitulatif du Marché à Engager</CardTitle>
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

                                    {/* Display who signed the contract */}
                                    {project.contract?.signedByST && project.history && (() => {
                                        // Find the ST user who signed the contract
                                        const stSignatureEvent = project.history.find(h => h.action === 'Signature technique appliquée');
                                        const stUser = stSignatureEvent?.userId ? allUsers.find((u: User) => u.id === stSignatureEvent.userId) : null;

                                        return (
                                            <div className="space-y-1">
                                                <p className="font-medium text-muted-foreground">Signé par le ST</p>
                                                <p className="font-semibold">
                                                    {stUser ? (
                                                        <>{stUser.fullName} ({stUser.role})</>
                                                    ) : (
                                                        'Service Technique'
                                                    )}
                                                    {stSignatureEvent?.actionDate && (
                                                        <span className="block text-xs text-muted-foreground font-normal">
                                                            Le {formatDateTime(stSignatureEvent.actionDate, 'd MMMM yyyy')}
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                        );
                                    })()}

                                    {/* Display previous budget rejection reasons if any */}
                                    {project.contract?.budgetRejectionReason && (
                                        <div className="space-y-1">
                                            <p className="font-medium text-muted-foreground">Raisons du rejet budgétaire précédent</p>
                                            <p className="font-semibold text-destructive">
                                                {project.contract.budgetRejectionReason}
                                            </p>
                                        </div>
                                    )}

                                    {/* Display any untreated revisions from SM or CE */}
                                    {project.dao.revisions && project.dao.revisions.length > 0 && (
                                        <div className="space-y-1">
                                            <p className="font-medium text-muted-foreground">Historique des révisions</p>
                                            <div className="space-y-2 max-h-40 overflow-y-auto p-2 bg-muted/50 rounded">
                                                {[...project.dao.revisions]
                                                    .filter(revision => revision.treated === false)
                                                    .reverse()
                                                    .map((revision, index) => {
                                                        const revisionUser = revision.userId
                                                            ? allUsers.find((u: User) => u.id === revision.userId)
                                                            : null;

                                                        return (
                                                            <div key={index} className="text-xs border-l-2 border-l-muted-foreground/20 pl-2">
                                                                <p className="font-medium">
                                                                    {revisionUser
                                                                        ? `${revisionUser.fullName} (${revisionUser.role})`
                                                                        : `${revision.from === 'SM' ? 'Service Marché' : revision.from === 'CE' ? 'Commission Évaluation' : revision.from}`}
                                                                    <span className="text-muted-foreground"> • {formatDateTime(revision.date, 'd MMMM yyyy')}</span>
                                                                </p>
                                                                <p className="text-muted-foreground italic">{revision.comment}</p>
                                                            </div>
                                                        );
                                                    })}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Lots Section */}
                                <LotsList lots={project.dao.lots} />

                                {project.bids && project.bids.length > 0 && (
                                    <div>
                                        <h4 className="font-medium text-sm text-muted-foreground mb-2">Soumissionnaires</h4>
                                        <div className="border rounded-md">
                                            <Table>
                                                <TableBody>
                                                    {project.bids.map(bid => (
                                                        <TableRow key={bid.id}>
                                                            <TableCell className="font-medium">{bid.companyName || 'N/A'}</TableCell>
                                                            {/* <TableCell className="text-right">
                                                                <Button variant="ghost" size="sm" asChild>
                                                                    <a href={bid.documents?.[0]?.url} target="_blank" rel="noopener noreferrer">
                                                                        <Download className="mr-2 h-4 w-4" />
                                                                        Voir l'offre
                                                                    </a>
                                                                </Button>
                                                            </TableCell> */}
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
                                <CardTitle>Marchés en Attente d'Approbation</CardTitle>
                                <CardDescription>{pendingBudgetMarkets.length} marché(s) en attente de votre approbation budgétaire.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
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
                                    const marketLots = project.dao.lots.filter(lot => market.lotIds?.includes(lot.id!));
                                    const awardedCompanies = marketLots.map(lot => {
                                        const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
                                        return bid?.companyName || 'N/A';
                                    }).join(', ');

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
                    </div>
                )}
            </TabsContent>

            <TabsContent value="history">
                <HistoryLog history={project.history} />
            </TabsContent>
        </Tabs>
    );
}