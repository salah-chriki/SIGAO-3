'use client';

import type { HistoryEvent, ProjectKpis } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMemo } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { TransitionLink } from '@/components/shared/transition-link';
import { HISTORY_ACTIONS, HISTORY_ACTION_DISPLAY_NAMES } from '@/lib/organization';
import { ListX } from 'lucide-react';

interface RecentActivityProps {
  projects: ProjectKpis[];
}

export function RecentActivity({ projects }: RecentActivityProps) {
    const recentHistory = useMemo(() => {
        const allHistory: (HistoryEvent & { projectName: string, projectId: string })[] = [];
        projects.forEach(project => {
            project.history.forEach(event => {
                allHistory.push({ ...event, projectName: project.name, projectId: project.id });
            });
        });
        return allHistory
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
            .slice(0, 5);
    }, [projects]);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Activité Récente</CardTitle>
                <CardDescription>Les 5 dernières actions sur l'ensemble des projets.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {recentHistory.length > 0 ? recentHistory.map((event) => {
                    const actionKey = event.action as keyof typeof HISTORY_ACTIONS;
                    const actionText = (HISTORY_ACTION_DISPLAY_NAMES[actionKey] || event.action).toLowerCase();
                    return (
                    <div key={event.id} className="flex items-center gap-4">
                        <Avatar className="h-9 w-9">
                            <AvatarFallback>{event.userName?.charAt(0) || '?'}</AvatarFallback>
                        </Avatar>
                        <div className="grid gap-1 text-sm">
                           <p className="font-medium">
                                <span className="font-bold">{event.userName}</span> ({event.role}) a {actionText} pour le projet <TransitionLink href={`/daos/${event.projectId}`} className="text-primary hover:underline">{event.projectName}</TransitionLink>.
                           </p>
                           <p className="text-xs text-muted-foreground">
                               {formatDistanceToNow(new Date(event.timestamp), { addSuffix: true, locale: fr })}
                           </p>
                        </div>
                    </div>
                )}) : 
                <div className="flex flex-col items-center justify-center h-[280px] text-muted-foreground">
                    <ListX className="w-12 h-12 mb-4" />
                    <p className="font-medium">Aucune activité récente.</p>
                </div>}
            </CardContent>
        </Card>
    );
}
