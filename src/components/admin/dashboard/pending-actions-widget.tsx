'use client';

import type { UserRole, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useEffect, useMemo, useState } from 'react';
import { TransitionLink } from '@/components/shared/transition-link';
import { ListTodo, CheckCircle } from 'lucide-react';
import { Badge, badgeVariants } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { VariantProps } from 'class-variance-authority';
import { useDirectionStore } from '@/stores/direction-store';
import { PROJECT_STAGES } from '@/lib/organization';
import { useProjectStore } from '@/stores/project-store';
import { isFlagOn } from '@/lib/feature-flags';
import { getPendingActionProjects } from '@/lib/data';
import type { Project } from '@/lib/types';


// The projects the rules below run on. With PER_VIEW_DATA on (perf/adr/0002 step 2) a slim list from
// /projects/pending-action-projects with exactly the fields the rules read, instead of the full project list.
function usePendingActionInput(): Project[] {
    const { projects } = useProjectStore();
    const perViewData = isFlagOn('PER_VIEW_DATA');
    const [slim, setSlim] = useState<Project[] | null>(null);
    useEffect(() => {
        if (perViewData) getPendingActionProjects().then(setSlim).catch(() => setSlim([]));
    }, [perViewData]);
    return perViewData ? slim ?? [] : projects;
}

interface PendingAction {
    projectId: string;
    projectName: string;
    actionText: string;
    waitingForRole: UserRole;
    waitingForUser?: string;
    waitingForDirection?: string;
    stage: string;
}

const roleVariantMap: Record<UserRole, VariantProps<typeof badgeVariants>['variant']> = {
    "Admin": "destructive",
    "ST": "default",
    "SM": "success",
    "CE": "warning",
    "SB": "warning",
    "SOR": "secondary",
    "TP": "secondary",
};

export function PendingActionsWidget() {
    const { directions } = useDirectionStore();
    const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const projects = usePendingActionInput();

    const pendingActions = useMemo(() => {
        const actions: PendingAction[] = [];

        for (const project of projects) {
            let responsibleUser: User | undefined;
            let actionText: string | undefined;
            let waitingForRole: UserRole | undefined;

            switch (project.stage) {
                case PROJECT_STAGES.VALIDATION_SM:
                    actionText = 'Valider le DAO';
                    waitingForRole = 'SM';
                    break;
                case PROJECT_STAGES.VALIDATION_CE:
                    actionText = 'Évaluer l\'appel d\'offres';
                    waitingForRole = 'CE';
                    break;
                case PROJECT_STAGES.VALIDATION_ESTIMATION_SB:
                    actionText = 'Valider l\'estimation';
                    waitingForRole = 'SB';
                    break;
                case PROJECT_STAGES.CONTRACTING:
                    // Check markets for pending actions
                    const pendingST = project.markets?.some(m => m.stage === PROJECT_STAGES.CONTRACTING && !m.contract?.signedByST);
                    const pendingSB = project.markets?.some(m => m.stage === PROJECT_STAGES.CONTRACTING && m.contract?.signedByST && !m.contract?.budgetApproved);
                    if (pendingST) {
                        actionText = 'Signer le(s) contrat(s) (technique)';
                        waitingForRole = 'ST';
                    } else if (pendingSB) {
                        actionText = 'Approuver le(s) budget(s)';
                        waitingForRole = 'SB';
                    }
                    break;
                case PROJECT_STAGES.RECEPTION:
                    if (project.execution?.status === 'En attente de réception') {
                        actionText = 'Désigner la commission';
                        waitingForRole = 'ST';
                    } else if (project.execution?.receptionCommission && !project.execution?.receptionReport) {
                        actionText = 'Valider la réception provisoire';
                        waitingForRole = 'ST';
                    }
                    break;
                case PROJECT_STAGES.LIQUIDATION:
                    if (project.execution?.invoice?.isCertified && project.payment?.status === 'À traiter') {
                        actionText = 'Initier le dossier de paiement';
                        waitingForRole = 'SM';
                    } else if (project.payment?.status === 'En examen SOR') {
                        actionText = 'Examiner le dossier de paiement';
                        waitingForRole = 'SOR';
                    } else if (project.payment?.status === 'En examen TP') {
                        actionText = 'Approuver le paiement final';
                        waitingForRole = 'TP';
                    }
                    break;
            }

            if (actionText && waitingForRole) {
                actions.push({
                    projectId: project.id,
                    projectName: project.name,
                    actionText,
                    waitingForRole,
                    stage: project.stage,
                    waitingForDirection: directionMap.get(project.directionId),
                });
            }
        }
        return actions;
    }, [projects, directionMap]);

    return (
        <Card className="h-full">
            <CardHeader>
                <div className="flex items-center gap-2">
                    <ListTodo className="h-5 w-5" />
                    <CardTitle>File d'Actions en Attente</CardTitle>
                </div>
                <CardDescription>Actions requises pour faire avancer les projets.</CardDescription>
            </CardHeader>
            <CardContent>
                {pendingActions.length > 0 ? (
                    <ScrollArea className="h-[400px]" type="always">
                        <div className="space-y-4">
                            {pendingActions.map((action) => (
                                <div key={`${action.projectId}-${action.actionText}`} className="flex items-start gap-4">
                                    <div className="flex flex-col items-center w-16 shrink-0 text-center">
                                        <Badge variant={roleVariantMap[action.waitingForRole] || 'secondary'} className="w-12 justify-center">{action.waitingForRole}</Badge>
                                        {action.waitingForDirection && <span className="text-xs text-muted-foreground mt-1">{action.waitingForDirection}</span>}
                                    </div>
                                    <div className="text-sm">
                                        <p className="font-medium">{action.actionText}</p>
                                        <TransitionLink href={`/dao/${action.projectId}`} className="text-xs text-muted-foreground hover:underline">
                                            Projet: {action.projectName}
                                        </TransitionLink>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </ScrollArea>
                ) : (
                    <div className="text-center py-12 text-muted-foreground flex flex-col items-center justify-center h-full">
                        <CheckCircle className="mx-auto h-8 w-8 mb-2" />
                        <p className="font-medium">Aucune action en attente</p>
                        <p className="text-xs">Tous les projets avancent comme prévu.</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
