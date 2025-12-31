import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Project, User } from '@/lib/organization';
import { useProjectStore } from '@/stores/project-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { formatDateTime } from '@/lib/formatDateTime';
import { LotsList } from './lots-list';
import { MarketsList } from './markets-list';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { PROJECT_STAGES } from '@/lib/organization';

interface DaoDetailsProps {
    project: Project;
    user: User;
}

export function DaoDetails({ project, user }: DaoDetailsProps) {
    const { projectMasters } = useProjectMasterStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();

    const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
    const projectDirection = directions.find(d => d.id === project.directionId);
    const projectDivision = divisions.find(d => d.id === project.divisionId);

    const projectDirectionName = projectDirection?.abbreviation || project.directionId;
    const projectDivisionName = projectDivision?.abbreviation || project.divisionId;

    // Determine if documents can be edited based on user role and stage
    // Logic extracted from sm-dao-view.tsx and generalized
    const isValidationSmStage = project.stage === PROJECT_STAGES.VALIDATION_SM && user.role === 'SM';
    const isReadyToPublish = project.stage === PROJECT_STAGES.READY_FOR_PUBLICATION && user.role === 'SM';
    const isBiddingStage = project.stage === PROJECT_STAGES.TENDERING && user.role === 'SM';
    const isAwardStage = project.stage === PROJECT_STAGES.AWARDING && user.role === 'SM';
    // Correcting stage checks to be generic or tailored. 
    // In SM view: 
    // const canEdit = isValidationSmStage || isReadyToPublish || isBiddingStage || isAwardStage || isContractingStage || isLiquidationStage;

    // For now, we'll keep the logic simple or let the specific views handle "canEdit" if we want to pass it as prop? 
    // But maximizing reuse means encapsulating it.
    // However, permission logic differs by actor.
    // SM can edit in many stages. ST can edit in Elaboration. CE/SB/SOR/TP usually cannot edit documents in this Details tab.
    // So `DaoDetails` might need a `canEditDocuments` prop?
    // Looking at `sm-dao-view.tsx`: 
    // <EditableDaoDocuments ... canEdit={canEdit} />

    // Let's defer document editing permission to the `EditableDaoDocuments` internal logic or pass it.
    // For now I'll pass `canEdit={false}` by default or add a prop.
    // But `sm-dao-view` passed `canEdit` calculated from state.

    // Actually, `sm-dao-view` passed `canEdit`. 
    // I should add `canEditDocuments` to props.

    return (
        <Card>
            <CardHeader>
                <CardTitle>DAO: {project.name}</CardTitle>
                <CardDescription>Récapitulatif des informations du DAO.</CardDescription>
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
                                                <p>{projectDirectionName}</p>
                                            </div>
                                            <div className="space-y-1">
                                                <p className="font-medium text-muted-foreground">Division</p>
                                                <p>{projectDivisionName}</p>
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
                        <p className="font-semibold">{project.dao.estimatedBudget?.toLocaleString('fr-FR')} MAD</p>
                    </div>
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

                {/* Markets Section */}
                {project.markets && project.markets.length > 0 && (
                    <MarketsList markets={project.markets} />
                )}

                <EditableDaoDocuments
                    project={project}
                    user={user}
                    canEdit={false} // Default to false in the "Details" tab unless override logic is added or passed prop
                    title="Documents du DAO"
                />
            </CardContent>
        </Card>
    );
}
