'use client';

import type { Project } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMemo, useEffect } from 'react';
import { addDays, differenceInDays } from 'date-fns';
import { AlertTriangle, Clock } from 'lucide-react';
import { TransitionLink } from '@/components/shared/transition-link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useUserStore } from '@/stores/user-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useProjectStore } from '@/stores/project-store';
import { PROJECT_STAGES } from '@/lib/organization';

const MILESTONE_NAMES = {
    'Ouverture des Plis': "Ouverture des plis",
    'Attribution du Marché': "Information de l’attributaire",
};

interface AlertsWidgetProps {
  projects: Project[];
}

export function AlertsWidget({ projects }: AlertsWidgetProps) {
    const { allUsers } = useUserStore();
    const { addNotification } = useNotificationStore();
    const { updateProject } = useProjectStore();

    // Effect for sending notifications for new delays
    useEffect(() => {
        const admin = allUsers.find(u => u.role === 'Admin');
        if (!admin) return;

        projects.forEach(project => {
            if (!project.dao.expectedLaunchDate || project.stage === PROJECT_STAGES.CLOSED) return;

            const launchDate = new Date(project.dao.expectedLaunchDate);
            const budget = project.dao.estimatedBudget;
            const nbrJoursOuverture = budget < 2000000 ? 21 : 40;
            const plannedOuverturePlis = addDays(launchDate, nbrJoursOuverture);
            
            // Check for "Ouverture des Plis" delay
            const actualOuvertureEvent = project.history.find(h => h.action.includes(MILESTONE_NAMES['Ouverture des Plis']));
            if (!actualOuvertureEvent && new Date() > plannedOuverturePlis) {
                const delay = differenceInDays(new Date(), plannedOuverturePlis);
                if (delay > 0 && !project.delayNotificationsSent?.['Ouverture des Plis']) {
                    addNotification({
                        userId: admin.id,
                        actorId: "user-admin",
                        projectId: project.id,
                        projectName: project.name,
                        message: `Le jalon "Ouverture des Plis" est en retard de ${delay} jour(s).`
                    });
                    updateProject({
                        ...project,
                        delayNotificationsSent: { ...project.delayNotificationsSent, 'Ouverture des Plis': true }
                    });
                }
            }

            // Check for "Attribution du Marché" delay
            const plannedAttribution = addDays(plannedOuverturePlis, 15);
            const actualAttributionEvent = project.history.find(h => h.action.includes(MILESTONE_NAMES['Attribution du Marché']));
            if (!actualAttributionEvent && new Date() > plannedAttribution && project.stage === PROJECT_STAGES.AWARDING) {
                 const delay = differenceInDays(new Date(), plannedAttribution);
                 if (delay > 0 && !project.delayNotificationsSent?.['Attribution du Marché']) {
                    addNotification({
                        userId: admin.id,
                        actorId: 'user-admin',
                        projectId: project.id,
                        projectName: project.name,
                        message: `Le jalon "Attribution du Marché" est en retard de ${delay} jour(s).`
                    });
                    updateProject({
                        ...project,
                        delayNotificationsSent: { ...project.delayNotificationsSent, 'Attribution du Marché': true }
                    });
                 }
            }
        });
    }, [projects, allUsers, addNotification, updateProject]);

    // Memo for displaying alerts in the UI
    const alerts = useMemo(() => {
        const delayedProjects: { name: string; id: string; delay: number }[] = [];

        projects.forEach(project => {
            if (!project.dao.expectedLaunchDate || project.stage === PROJECT_STAGES.CLOSED) return;
            
            const launchDate = new Date(project.dao.expectedLaunchDate);
            const budget = project.dao.estimatedBudget;
            const nbrJoursOuverture = budget < 2000000 ? 21 : 40;
            const plannedOuverturePlis = addDays(launchDate, nbrJoursOuverture);
            
            const actualOuverturePlisEvent = project.history.find(h => h.action.includes(MILESTONE_NAMES['Ouverture des Plis']));

            if (actualOuverturePlisEvent) {
                const delay = differenceInDays(new Date(actualOuverturePlisEvent.timestamp), plannedOuverturePlis);
                if (delay > 3) { // Threshold for significant delay
                    delayedProjects.push({ name: project.name, id: project.id, delay });
                }
            } else if (new Date() > plannedOuverturePlis && (project.stage === PROJECT_STAGES.TENDERING || project.stage === PROJECT_STAGES.VALIDATION_CE || project.stage === PROJECT_STAGES.VALIDATION_SM || project.stage === PROJECT_STAGES.ELABORATION)) {
                const delay = differenceInDays(new Date(), plannedOuverturePlis);
                 if (delay > 0) {
                    delayedProjects.push({ name: project.name, id: project.id, delay });
                 }
            }
        });

        return { delayedProjects: delayedProjects.sort((a,b) => b.delay - a.delay) };
    }, [projects]);

    return (
        <Card className="h-full">
            <CardHeader>
                <CardTitle>Alertes & Priorités</CardTitle>
                <CardDescription>Projets nécessitant une attention immédiate.</CardDescription>
            </CardHeader>
            <CardContent>
                {alerts.delayedProjects.length > 0 ? (
                    <Alert variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Projets en Retard</AlertTitle>
                        <AlertDescription>
                            <ul className="mt-2 space-y-1">
                                {alerts.delayedProjects.slice(0, 5).map(p => (
                                    <li key={p.id}>
                                        <TransitionLink href={`/daos/${p.id}`} className="hover:underline">{p.name}</TransitionLink> - <span className="font-semibold">{p.delay} jours de retard</span>
                                    </li>
                                ))}
                            </ul>
                        </AlertDescription>
                    </Alert>
                ) : (
                    <div className="text-center py-8 text-muted-foreground flex flex-col items-center justify-center h-full">
                        <Clock className="mx-auto h-8 w-8 mb-2" />
                        <p>Aucun projet n'est actuellement en retard.</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
