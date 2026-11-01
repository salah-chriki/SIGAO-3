'use client';

import type { Project, User, UserRole } from '@/lib/types';
import { HistoryLog } from '@/components/shared/history-log';
import { UserCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { DaoDetails } from './dao-details';
import { AoActors } from './ao-actors';
import { useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ProvisionalTimeline } from './provisional-timeline';
import { PROJECT_STAGES, CE_FULL_NAME, isClosedUnsuccessful } from '@/lib/organization';
import { hasUserPermission } from '@/lib/user-permissions';

interface AdminDaoViewProps {
    project: Project;
    user: User; // The admin user
}

export default function AdminDaoView({ project, user }: AdminDaoViewProps) {
    const pendingActionInfo = useMemo(() => {
        if (project.stage === PROJECT_STAGES.CLOSED) {
            return {
                actionDescription: isClosedUnsuccessful(project.history)
                    ? "Appel d'offres déclaré infructueux : le dossier est clôturé sans attribution."
                    : 'Ce projet est terminé et archivé.',
                responsibleUser: null
            };
        }

        let responsibleRole: UserRole | undefined;
        let actionDescription = "Le projet est en attente d'une action.";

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
                actionDescription = `Le projet est en attente d'évaluation par le ${CE_FULL_NAME}.`;
                break;
            case PROJECT_STAGES.VALIDATION_ESTIMATION_SB:
                responsibleRole = 'SB';
                actionDescription = `Le projet est en attente de validation de l'estimation par le Service Budgétaire.`;
                break;
            case PROJECT_STAGES.READY_FOR_PUBLICATION:
            case PROJECT_STAGES.TENDERING:
            case PROJECT_STAGES.AWARDING:
                responsibleRole = 'SM';
                actionDescription = `Le projet est en attente d'une action du Service Marché.`;
                break;
            case PROJECT_STAGES.CONTRACTING: {
                // The contracting steps run in a fixed per-market order (see the SM
                // checklist in sm-dao-actions/contracting-actions.tsx):
                //   Titulaire (SM) -> Signature Technique (ST) -> Approbation Marché (SM)
                //   -> Engagement Budgétaire (SB) -> Notification/Remise/Caution/OS (SM).
                // For each market we find the first step not yet done and take its role.
                // Markets/lots may sit at different steps, so we report every blocking role.
                const contractingMarkets = project.markets?.filter(m => m.stage === PROJECT_STAGES.CONTRACTING) ?? [];
                const stepMessages: Record<'ST' | 'SB' | 'SM', string> = {
                    ST: `Le projet est en attente de signature(s) technique(s).`,
                    SB: `Le projet est en attente d'approbation(s) budgétaire(s).`,
                    SM: `Le projet est en attente des actions de contractualisation.`,
                };
                const blockingRoleForMarket = (m: (typeof contractingMarkets)[number]): 'ST' | 'SB' | 'SM' => {
                    const c = m.contract;
                    if (!c?.signedByHolder) return 'SM';   // Signature du Titulaire
                    if (!c?.signedByST) return 'ST';       // Signature Technique
                    if (!c?.marketApproved) return 'SM';   // Approbation Marché
                    if (!c?.budgetApproved) return 'SB';   // Engagement Budgétaire
                    return 'SM';                            // Visa / Notification / Remise / Caution / OS
                };
                const pendingRoles = new Set<'ST' | 'SB' | 'SM'>();
                for (const m of contractingMarkets) {
                    pendingRoles.add(blockingRoleForMarket(m));
                }
                // Keep a stable, sequence-ordered output regardless of Set insertion order.
                const orderedRoles = (['ST', 'SB', 'SM'] as const).filter(r => pendingRoles.has(r));
                if (orderedRoles.length > 0) {
                    responsibleRole = orderedRoles.join(', ') as UserRole;
                    actionDescription = orderedRoles.map(r => stepMessages[r]).join(' ');
                }
                break;
            }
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
                <DaoDetails
                    project={project}
                    user={user}
                    canEditDocuments={false}
                >
                    <Alert variant="default" className="bg-primary/5 border-primary/20 mt-6">
                        <UserCheck className="h-4 w-4" />
                        <AlertTitle>Action en Attente</AlertTitle>
                        <AlertDescription>
                            {pendingActionInfo.actionDescription}
                            {pendingActionInfo.responsibleRole && (
                                <p className="mt-2">Responsable: <span className="font-semibold">{pendingActionInfo.responsibleRole}</span></p>
                            )}
                        </AlertDescription>
                    </Alert>
                </DaoDetails>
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
                                        <TableHead>Identifiant Commun de l'Entreprise (ICE)</TableHead>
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
                                                                        <p className="font-medium text-muted-foreground">Identifiant Commun de l'Entreprise (ICE)</p>
                                                                        <p>{bid.taxId || 'N/A'}</p>
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <p className="font-medium text-muted-foreground">Date de Soumission</p>
                                                                        <p>{formatDateTime(bid.submissionDate, 'd MMMM yyyy', false)}</p>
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
                                            <TableCell>{formatDateTime(bid.submissionDate, 'd MMMM yyyy', false)}</TableCell>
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
                                                    <p className="font-medium text-muted-foreground">Identifiant Commun de l'Entreprise (ICE)</p>
                                                    <p>{awardedBid.taxId || 'N/A'}</p>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="font-medium text-muted-foreground">Date de Soumission</p>
                                                    <p>{formatDateTime(awardedBid.submissionDate, 'd MMMM yyyy', false)}</p>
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

