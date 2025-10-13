
'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { HistoryEvent, ProjectStage, UserRole } from '@/lib/types';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge, badgeVariants } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import React from 'react';
import type { VariantProps } from 'class-variance-authority';
import { stageVariantMap, STAGE_DISPLAY_NAMES, HISTORY_ACTION_DISPLAY_NAMES, HISTORY_ACTIONS } from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';

const roleVariantMap: Record<UserRole, VariantProps<typeof badgeVariants>['variant']> = {
    "Admin": "destructive",
    "ST": "default",
    "SM": "success",
    "CE": "warning",
    "SB": "warning",
    "SOR": "secondary",
    "TP": "secondary",
};


function HistoryLogSkeleton() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Historique des Actions</CardTitle>
        <CardDescription>Un journal d'audit détaillé de toutes les actions et changements de statut pour ce projet.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="border rounded-md p-4">
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center space-x-4">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="h-5 w-16" />
                    <Skeleton className="h-5 flex-1" />
                </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}


export const HistoryLog = React.memo(function HistoryLog({ history }: { history: HistoryEvent[] }) {
  const hasHydrated = useHasHydrated();

  const getActionDisplay = (action: string) => {
    const [first, ...rest] = action.split(' ');    
    const displayFirst = HISTORY_ACTION_DISPLAY_NAMES[first as keyof typeof HISTORY_ACTIONS] || first;
    return rest.length > 0 ? `${displayFirst} ${rest.join(' ')}` : displayFirst;
  };

  if (!hasHydrated) {
    return <HistoryLogSkeleton />;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Historique des Actions</CardTitle>
        <CardDescription>Un journal d'audit détaillé de toutes les actions et changements de statut pour ce projet.</CardDescription>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[400px] border rounded-md">
            <Table>
                <TableHeader className="sticky top-0 bg-card">
                    <TableRow>
                        <TableHead>Date d'enregistrement</TableHead>
                        <TableHead>Date de l'action</TableHead>
                        <TableHead>Étape</TableHead>
                        <TableHead>Utilisateur</TableHead>
                        <TableHead>Rôle</TableHead>
                        <TableHead className="w-[40%]">Action & Détails</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>                  
                    {history.map(event => (
                        <TableRow key={event.id}>
                            <TableCell className="whitespace-nowrap">{formatDateTime(event.timestamp, 'd MMMM yyyy HH:mm')}</TableCell>
                            <TableCell className="whitespace-nowrap">{event.actionDate ? formatDateTime(event.actionDate, 'd MMMM yyyy') : '-'}</TableCell>
                            <TableCell>
                                {event.stage && (
                                    <Badge variant={stageVariantMap[event.stage as ProjectStage] || 'secondary'}>{STAGE_DISPLAY_NAMES[event.stage as ProjectStage]}</Badge>
                                )}
                            </TableCell>
                            <TableCell>{event.userName}</TableCell>
                            <TableCell>
                                <Badge variant={roleVariantMap[event.role as UserRole] || 'secondary'}>{event.role}</Badge>
                            </TableCell>
                            <TableCell>
                                <div className="font-medium">{getActionDisplay(event.action)}</div>
                                {event.details && <blockquote className="mt-1 pl-2 border-l-2 border-slate-300 italic text-muted-foreground text-xs">{event.details}</blockquote>}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </ScrollArea>
      </CardContent>
    </Card>
  );
});
