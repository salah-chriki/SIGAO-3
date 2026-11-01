'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { HistoryEvent, ProjectStage, UserRole, Market } from '@/lib/types';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge, badgeVariants } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import React, { useMemo } from 'react';
import type { VariantProps } from 'class-variance-authority';
import {
  stageVariantMap,
  STAGE_DISPLAY_NAMES,
  HISTORY_ACTION_DISPLAY_NAMES,
  HISTORY_ACTIONS,
} from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { FileText, Package } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { hasUserPermission } from '@/lib/user-permissions';

const roleVariantMap: Record<UserRole, VariantProps<typeof badgeVariants>['variant']> = {
  Admin: 'destructive',
  FunctionalAdmin: 'outline',
  Consultant: 'outline',
  ST: 'default',
  SM: 'success',
  CE: 'warning',
  SB: 'warning',
  SOR: 'secondary',
  TP: 'secondary',
};

function HistoryLogSkeleton() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Historique des Actions</CardTitle>
        <CardDescription>
          Un journal d'audit détaillé de toutes les actions et changements de statut pour ce projet.
        </CardDescription>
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
  );
}

export const HistoryLog = React.memo(function HistoryLog({
  history,
  markets,
}: {
  history: HistoryEvent[];
  markets?: Market[];
}) {
  const hasHydrated = useHasHydrated();
  const { user } = useAuthStore();
  const canAccessHistory = hasUserPermission(user, 'AccessAOHistory');

  const getActionDisplay = (action: string) => {
    const [first, ...rest] = action.split(' ');
    const displayFirst = HISTORY_ACTION_DISPLAY_NAMES[first as keyof typeof HISTORY_ACTIONS] || first;
    return rest.length > 0 ? `${displayFirst} ${rest.join(' ')}` : displayFirst;
  };

  // Separate project history from market history
  const { projectHistory, marketHistory } = useMemo(() => {
    const projectHistory = history.filter(h => !h.marketId);
    const marketHistory = history.filter(h => !!h.marketId);
    return { projectHistory, marketHistory };
  }, [history]);

  // Group market history by marketId
  const marketHistoryGrouped = useMemo(() => {
    const grouped = new Map<string, HistoryEvent[]>();
    marketHistory.forEach(event => {
      const marketId = event.marketId!;
      if (!grouped.has(marketId)) {
        grouped.set(marketId, []);
      }
      grouped.get(marketId)!.push(event);
    });
    return grouped;
  }, [marketHistory]);

  // Helper to get market reference by id with index fallback
  const getMarketReference = (marketId: string, index: number) => {
    const market = markets?.find(m => m.id === marketId);
    if (market?.reference) {
      return market.reference;
    }
    return `Marché ${index + 1} (référence non renseignée)`;
  };

  const renderHistoryTable = (events: HistoryEvent[]) => (
    <ScrollArea className="h-[400px] border rounded-lg shadow-sm">
      <Table>
        <TableHeader className="sticky top-0 bg-muted/50 backdrop-blur-sm">
          <TableRow className="hover:bg-transparent">
            <TableHead className="font-semibold">Date d'enregistrement</TableHead>
            <TableHead className="font-semibold">Date de l'action</TableHead>
            <TableHead className="font-semibold">Étape</TableHead>
            <TableHead className="font-semibold">Utilisateur</TableHead>
            <TableHead className="font-semibold">Rôle</TableHead>
            <TableHead className="font-semibold w-[40%]">Action & Détails</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.map((event, idx) => (
            <TableRow
              key={event.id}
              className={cn(idx % 2 === 0 ? 'bg-background' : 'bg-muted/30', 'hover:bg-muted/50 transition-colors')}
            >
              <TableCell className="whitespace-nowrap text-sm">
                {formatDateTime(event.timestamp, 'd MMMM yyyy HH:mm')}
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm">
                {event.actionDate ? (
                  formatDateTime(event.actionDate, 'd MMMM yyyy', false)
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>
                {event.stage && (
                  <Badge variant={stageVariantMap[event.stage as ProjectStage] || 'secondary'} className="text-xs">
                    {STAGE_DISPLAY_NAMES[event.stage as ProjectStage]}
                  </Badge>
                )}
              </TableCell>
              <TableCell className="text-sm font-medium">{event.userName}</TableCell>
              <TableCell>
                <Badge variant={roleVariantMap[event.role as UserRole] || 'secondary'} className="text-xs">
                  {event.role}
                </Badge>
              </TableCell>
              <TableCell>
                <div className="font-medium text-sm">{getActionDisplay(event.action)}</div>
                {event.details && (
                  <blockquote className="mt-1.5 pl-2 border-l-2 border-primary/30 italic text-muted-foreground text-xs">
                    {event.details}
                  </blockquote>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ScrollArea>
  );

  if (!hasHydrated) {
    return <HistoryLogSkeleton />;
  }

  if (!canAccessHistory) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Historique des Actions</CardTitle>
        <CardDescription>
          Un journal d'audit détaillé de toutes les actions et changements de statut pour ce projet.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="project" className="w-full">
          <TabsList className="mb-4 w-full grid grid-cols-2">
            <TabsTrigger value="project" className="gap-2">
              <FileText className="h-4 w-4" />
              Appel d’offre
            </TabsTrigger>
            <TabsTrigger value="markets" className="gap-2">
              <Package className="h-4 w-4" />
              Marchés
            </TabsTrigger>
          </TabsList>

          <TabsContent value="project">
            {projectHistory.length > 0 ? (
              renderHistoryTable(projectHistory)
            ) : (
              <div className="text-center py-12 border-2 border-dashed rounded-lg">
                <FileText className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
                <p className="text-muted-foreground">Aucun historique de projet.</p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="markets">
            {marketHistoryGrouped.size > 0 ? (
              <Accordion type="multiple" defaultValue={Array.from(marketHistoryGrouped.keys())} className="space-y-3">
                {Array.from(marketHistoryGrouped.entries()).map(([marketId, events], index) => (
                  <AccordionItem key={marketId} value={marketId} className="border rounded-lg px-4">
                    <AccordionTrigger className="hover:no-underline py-3">
                      <div className="flex items-center gap-2">
                        <Package className="h-4 w-4 text-primary" />
                        <span className="font-semibold text-sm text-primary">
                          {getMarketReference(marketId, index)}
                        </span>
                        <Badge variant="secondary" className="ml-2 text-xs">
                          {events.length}
                        </Badge>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>{renderHistoryTable(events)}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            ) : (
              <div className="text-center py-12 border-2 border-dashed rounded-lg">
                <Package className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
                <p className="text-muted-foreground">Aucun historique de marché.</p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
});
