'use client';

import { formatDateTime } from "@/lib/formatDateTime";
import type { Project, User, UserRole } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { HistoryLog } from '@/components/shared/history-log';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { AoActors } from './ao-actors';
import { LotsList } from './lots-list';
import { MarketsList } from './markets-list';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ProvisionalTimeline } from './provisional-timeline';
import { useAuthStore } from '@/stores/auth-store';
import { PROJECT_STAGES } from '@/lib/organization';
import { hasUserPermission } from '@/lib/user-permissions';

interface AdminDaoViewProps {
    project: Project;
    user: User; // The admin user
}

export default function AdminDaoView({ project, user }: AdminDaoViewProps) {
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();
    const { allUsers } = useAuthStore();
    const userMap = useMemo(() => new Map(allUsers.map(u => [u.id, u])), [allUsers]);

    const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
    // Get awarded bids from lots (new architecture)
    const awardedBids = useMemo(() => {
        return project.dao.lots
            .filter(lot => lot.awardedBidId)
            .map(lot => lot.bids?.find(b => b.id === lot.awardedBidId))
            .filter(Boolean);
    }, [project.dao.lots]);
    const awardedBid = awardedBids[0]; // For backwards compatibility

    const projectDirectionName = directionAbbrMap.get(project.directionId) || project.directionId;
    const projectDivisionName = divisionAbbrMap.get(project.divisionId) || project.divisionId;

    const pmDirectionName = projectMaster ? directionAbbrMap.get(projectMaster.directionId) : '';
    const pmDivisionName = projectMaster ? divisionAbbrMap.get(projectMaster.divisionId) : '';

    const pendingActionInfo = useMemo(() => {
        if (project.stage === PROJECT_STAGES.CLOSED) {
            return {
                actionDescription: 'Ce projet est terminé et archivé.',
                responsibleUser: null
            };
        }

        let responsibleRole: UserRole | undefined;
        let actionDescription = "Le projet est en attente d'une action.";
        let roleToFind: UserRole | undefined;

        switch (project.stage) {
            case PROJECT_STAGES.ELABORATION:
                responsibleRole = 'ST';
                actionDescription = `Le projet est en cours d'élaboration ou de révision par le Service Technique.`;
                break;
            case PROJECT_STAGES.VALIDATION_SM:
                responsibleRole = 'SM';
                actionDescription = `Le projet est en attente de validation par le Service Marché.`;
                break;
            case PROJECT_STAGES.VALIDATION_CE:
                responsibleRole = 'CE';
                actionDescription = `Le projet est en attente d'évaluation par la Commission d'Évaluation.`;
                break;
            case PROJECT_STAGES.READY_FOR_PUBLICATION:
            case PROJECT_STAGES.TENDERING:
            case PROJECT_STAGES.AWARDING:
                responsibleRole = 'SM';
                actionDescription = `Le projet est en attente d'une action du Service Marché.`;
                break;
            case PROJECT_STAGES.CONTRACTING:
                // Check markets for pending actions
                const pendingST = project.markets?.some(m => m.stage === PROJECT_STAGES.CONTRACTING && !m.contract?.signedByST);
                const pendingSB = project.markets?.some(m => m.stage === PROJECT_STAGES.CONTRACTING && m.contract?.signedByST && !m.contract?.budgetApproved);
                if (pendingST) {
                    responsibleRole = 'ST';
                    actionDescription = `Le projet est en attente de signature(s) technique(s).`;
                } else if (pendingSB) {
                    responsibleRole = 'SB';
                    actionDescription = `Le projet est en attente d'approbation(s) budgétaire(s).`;
                } else {
                    responsibleRole = 'SM';
                    actionDescription = `Le projet est en attente des actions de contractualisation.`;
                }
                break;
            case PROJECT_STAGES.EXECUTION:
                if (project.execution?.status === 'En cours' || project.execution?.status === 'Suspendu') {
                    responsibleRole = 'ST';
                    actionDescription = `Le projet est en cours d'exécution par le prestataire. Le ST doit demander la réception une fois le travail terminé.`;
                }
                break;
            case PROJECT_STAGES.RECEPTION:
                responsibleRole = 'ST';
                actionDescription = `Le projet est en attente des actions de réception par le Service Technique.`;
                break;
            case PROJECT_STAGES.LIQUIDATION:
                if (project.payment?.status === 'En examen SOR') {
                    responsibleRole = 'SOR';
                    actionDescription = `Le dossier de paiement est en attente d'examen.`;
                } else if (project.payment?.status === 'En examen TP') {
                    responsibleRole = 'TP';
                    actionDescription = `Le dossier de paiement est en attente d'approbation finale.`;
                } else {
                    responsibleRole = 'SM';
                    actionDescription = `Le projet est en attente des actions de liquidation.`;
                }
                break;
            default:
                actionDescription = "Aucune action n'est requise pour le moment.";
        }

        return { actionDescription, responsibleRole };
    }, [project]);

    const canViewHistory = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');


    return (
        <Tabs defaultValue="details" className="w-full">
            <TabsList className={`grid w-full ${canViewHistory ? 'grid-cols-4' : 'grid-cols-3'}`}>
                <TabsTrigger value="details">Détails</TabsTrigger>
                <TabsTrigger value="timeline">Échéancier</TabsTrigger>
                {/* <TabsTrigger value="bidders">Soumissionnaires</TabsTrigger> */}
                {/* <TabsTrigger value="contract">Contrat</TabsTrigger> */}
                <TabsTrigger value="actors">Les acteurs</TabsTrigger>
                {canViewHistory && <TabsTrigger value="history">Historique</TabsTrigger>}
            </TabsList>
            <TabsContent value="details" className="mt-4">
                <Card>
                    <CardHeader>
                        <CardTitle>Détails de l'appel d'offres</CardTitle>
                        <CardDescription>Récapitulatif des informations de l'appel d'offres.</CardDescription>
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
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="space-y-1">
                                                        <p className="font-medium text-muted-foreground">Nature</p>
                                                        <p>{projectMaster.nature}</p>
                                                    </div>
                                                    <div className="space-y-1">
                                                        <p className="font-medium text-muted-foreground">Mode Passation</p>
                                                        <p>{projectMaster.passationMode}</p>
                                                    </div>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Projet PPM</p>
                                                    <p>{projectMaster.isPpm ? 'Oui' : 'Non'}</p>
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
                            {/* <div className="space-y-1">
                                <p className="font-medium text-muted-foreground">Budget Estimé</p>
                                <p className="font-semibold">{project.dao.estimatedBudget?.toLocaleString('fr-FR')} MAD</p>
                            </div> */}
                            {project.dao.expectedLaunchDate && (
                                <div className="space-y-1">
                                    <p className="font-medium text-muted-foreground">Date de lancement prévue</p>
                                    <p className="font-semibold">{formatDateTime(project.dao.expectedLaunchDate, 'd MMMM yyyy')}</p>
                                </div>
                            )}
                            <div>
                                <h4 className="text-sm font-medium text-muted-foreground">Description</h4>
                                <p className="text-sm">{project.dao.description}</p>
                            </div>
                        </div>

                        {/* Lots Section */}
                        <LotsList 
                            lots={project.dao.lots} 
                            defaultCollapsed={project.stage === PROJECT_STAGES.CONTRACTING || project.stage === PROJECT_STAGES.EXECUTION || project.stage === PROJECT_STAGES.RECEPTION || project.stage === PROJECT_STAGES.LIQUIDATION || project.stage === PROJECT_STAGES.CLOSED}
                        />

                        {/* Markets Section - Show only if in contracting or later stages */}
                        {project.markets && project.markets.length > 0 && (
                            <MarketsList markets={project.markets} />
                        )}

                        <DaoDocumentList title="Documents de l'appel d'offres" />

                        <Alert variant="default" className="bg-primary/5 border-primary/20">
                            <UserCheck className="h-4 w-4" />
                            <AlertTitle>Action en Attente</AlertTitle>
                            <AlertDescription>
                                {pendingActionInfo.actionDescription}
                                {pendingActionInfo.responsibleRole && (
                                    <p className="mt-2">Responsable: <span className="font-semibold">{pendingActionInfo.responsibleRole}</span></p>
                                )}
                            </AlertDescription>
                        </Alert>
                    </CardContent>
                </Card>
            </TabsContent>
            <TabsContent value="timeline" className="mt-4">
                <ProvisionalTimeline project={project} />
            </TabsContent>
            {/* <TabsContent value="bidders" className="mt-4">
                <Card>
                    <CardHeader>
                        <CardTitle>Soumissionnaires</CardTitle>
                        <CardDescription>Liste des prestataires ayant soumis une offre pour ce projet.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {project.bids && project.bids.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Prestataire</TableHead>
                                        <TableHead>Identifiant Fiscal</TableHead>
                                        <TableHead>Date de Soumission</TableHead>
                                        <TableHead>Montant de l'Offre</TableHead>
                                        <TableHead>Délai d'Exécution</TableHead>
                                        <TableHead>Observations</TableHead>                                        
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {project.bids.map(bid => (
                                        <TableRow key={bid.id} className={cn(bid.id === awardedBid?.id && 'bg-success/10')}>
                                            <TableCell className="font-medium">
                                                <div className="flex items-center gap-2">
                                                    <Dialog>
                                                        <DialogTrigger asChild>
                                                            <Button variant="link" className="p-0 h-auto justify-start text-left text-sm font-normal leading-tight min-w-0 max-w-full" title={bid.companyName || 'N/A'}>
                                                                <span className="truncate block">{bid.companyName || 'N/A'}</span>
                                                            </Button>
                                                        </DialogTrigger>
                                                        <DialogContent>
                                                            <DialogHeader>
                                                                <DialogTitle>Détails du Soumissionnaire</DialogTitle>
                                                                <DialogDescription>{bid.companyName || 'N/A'}</DialogDescription>
                                                            </DialogHeader>
                                                            <div className="grid gap-4 py-4 text-sm">
                                                                <div className="grid grid-cols-2 gap-4">
                                                                    <div className="space-y-1">
                                                                        <p className="font-medium text-muted-foreground">Identifiant Fiscal</p>
                                                                        <p>{bid.taxId || 'N/A'}</p>
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <p className="font-medium text-muted-foreground">Date de Soumission</p>
                                                                        <p>{formatDateTime(bid.submissionDate, 'd MMMM yyyy, HH:mm')}</p>
                                                                    </div>
                                                                </div>
                                                                <div className="grid grid-cols-2 gap-4">
                                                                    <div className="space-y-1">
                                                                        <p className="font-medium text-muted-foreground">Montant de l'Offre</p>
                                                                        <p className="font-semibold">{typeof bid.amount === 'number' ? `${bid.amount.toLocaleString('fr-FR')} MAD` : 'N/A'}</p>
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <p className="font-medium text-muted-foreground">Délai d'Exécution</p>
                                                                        <p>{bid.executionTimeframe || 'N/A'}</p>
                                                                    </div>
                                                                </div>
                                                                {bid.observations && (
                                                                    <div className="space-y-1">
                                                                        <p className="font-medium text-muted-foreground">Observations</p>
                                                                        <p className="text-muted-foreground">{bid.observations || 'N/A'}</p>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </DialogContent>
                                                    </Dialog>
                                                    {bid.id === awardedBid?.id && <Badge variant="success">Attribué</Badge>}
                                                </div>
                                            </TableCell>
                                            <TableCell>{bid.taxId || 'N/A'}</TableCell>
                                            <TableCell>{formatDateTime(bid.submissionDate, 'd MMMM yyyy')}</TableCell>
                                            <TableCell>{typeof bid.amount === 'number' ? `${bid.amount.toLocaleString('fr-FR')} MAD` : 'N/A'}</TableCell>
                                            <TableCell>{bid.executionTimeframe || 'N/A'}</TableCell>
                                            <TableCell>{bid.observations || 'N/A'}</TableCell>                                            
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        ) : (
                            <p className="text-muted-foreground text-center py-4">Aucune soumission reçue.</p>
                        )}
                    </CardContent>
                </Card>
            </TabsContent> */}
            {/* <TabsContent value="contract" className="mt-4">
                {project.contract && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Contrat</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {awardedBid && (
                                <Dialog>
                                    <DialogTrigger asChild>
                                        <Alert variant="success" className="cursor-pointer hover:bg-success/10">
                                            <Trophy className="h-4 w-4" />
                                            <AlertTitle>Marché Attribué à: {awardedBid.companyName || (awardedBid as any).prestataireName || 'N/A'}</AlertTitle>
                                            <AlertDescription>Cliquez pour voir les détails de l'offre.</AlertDescription>
                                        </Alert>
                                    </DialogTrigger>
                                    <DialogContent>
                                        <DialogHeader>
                                            <DialogTitle>Détails de l'Attributaire</DialogTitle>
                                            <DialogDescription>{awardedBid.companyName || (awardedBid as any).prestataireName || 'N/A'}</DialogDescription>
                                        </DialogHeader>
                                        <div className="grid gap-4 py-4 text-sm">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Identifiant Fiscal</p>
                                                    <p>{awardedBid.taxId || 'N/A'}</p>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Date de Soumission</p>
                                                    <p>{formatDateTime(awardedBid.submissionDate, 'd MMMM yyyy')}</p>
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
                            )}
                            <Textarea value={project.contract.content || "Le brouillon du contrat n'a pas encore été généré."} readOnly rows={10} className="font-code bg-muted/50" />
                        </CardContent>
                    </Card>
                )}
            </TabsContent> */}
            <TabsContent value="actors" className="mt-4">
                <AoActors project={project} />
            </TabsContent>
            {canViewHistory && (
                <TabsContent value="history" className="mt-4">
                    <HistoryLog history={project.history} markets={project.markets} />
                </TabsContent>
            )}
        </Tabs>
    );
}

