'use client';

import type { Project, UserRole, User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMemo } from 'react';
import { TransitionLink } from '@/components/shared/transition-link';
import { AlertTriangle, ListTodo, CheckCircle } from 'lucide-react';
import { Badge, badgeVariants } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { VariantProps } from 'class-variance-authority';
import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { cn } from '@/lib/utils';
import { PROJECT_STAGES } from '@/lib/organization';
import { useProjectStore } from '@/stores/project-store';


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
    const { allUsers } = useAuthStore();
    const { directions } = useDirectionStore();
    const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const userMap = useMemo(() => new Map(allUsers.map(u => [u.id, u])), [allUsers]);
    const { projects } = useProjectStore();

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
                    responsibleUser = allUsers.find(u => u.role === 'SM' && u.directionId === project.directionId);
                    break;
                case PROJECT_STAGES.VALIDATION_CE:
                    actionText = 'Évaluer le DAO';
                    waitingForRole = 'CE';
                    responsibleUser = allUsers.find(u => u.role === 'CE' && u.directionId === project.directionId);
                    break;
                case PROJECT_STAGES.CONTRACTING:
                    if (!project.contract?.signedByST) {
                        actionText = 'Signer le contrat (technique)';
                        waitingForRole = 'ST';
                        responsibleUser = userMap.get(project.initiatorId);
                    } else if (!project.contract?.budgetApproved) {
                        actionText = 'Approuver le budget';
                        waitingForRole = 'SB';
                        responsibleUser = allUsers.find(u => u.role === 'SB' && u.directionId === project.directionId);
                    }
                    break;
                case PROJECT_STAGES.RECEPTION:
                     if (project.execution?.status === 'En attente de réception') {
                        actionText = 'Désigner la commission';
                        waitingForRole = 'ST';
                        responsibleUser = userMap.get(project.initiatorId);
                    } else if (project.execution?.receptionCommission && !project.execution?.receptionReport) {
                        actionText = 'Valider la réception provisoire';
                        waitingForRole = 'ST';
                        responsibleUser = userMap.get(project.initiatorId);
                    }
                    break;
                case PROJECT_STAGES.LIQUIDATION:
                    if (project.execution?.invoice?.isCertified && project.payment?.status === 'À traiter') {
                        actionText = 'Initier le dossier de paiement';
                        waitingForRole = 'SM';
                        responsibleUser = allUsers.find(u => u.role === 'SM' && u.directionId === project.directionId);
                    } else if (project.payment?.status === 'En examen SOR') {
                        actionText = 'Examiner le dossier de paiement';
                        waitingForRole = 'SOR';
                        responsibleUser = allUsers.find(u => u.role === 'SOR' && u.directionId === project.directionId);
                    } else if (project.payment?.status === 'En examen TP') {
                        actionText = 'Approuver le paiement final';
                        waitingForRole = 'TP';
                        responsibleUser = allUsers.find(u => u.role === 'TP' && u.directionId === project.directionId);
                    }
                    break;
            }

            if(actionText && waitingForRole) {
                actions.push({
                    projectId: project.id,
                    projectName: project.name,
                    actionText,
                    waitingForRole,
                    waitingForUser: responsibleUser?.fullName,
                    waitingForDirection: responsibleUser?.directionId ? directionMap.get(responsibleUser.directionId) : undefined,
                    stage: project.stage
                });
            }
        }
        return actions;
    }, [projects, allUsers, userMap, directionMap]);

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
                                         <p className="text-xs text-muted-foreground">
                                            Attribué à: <span className="font-semibold">{action.waitingForUser || 'N/A'}</span>
                                        </p>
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
