'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { HistoryEvent, ProjectStage, UserRole, Market } from '@/lib/types';
import { Badge, badgeVariants } from '@/components/ui/badge';
import { StageBadge } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils';
import React, { useMemo } from 'react';
import type { VariantProps } from 'class-variance-authority';
import {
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
import { EmptyState } from '@/components/ui/empty-state';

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

export const HistoryLog = React.memo(function HistoryLog({
  history,
  markets,
}: {
  history: HistoryEvent[];
  markets?: Market[];
}) {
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
    <Table containerClassName="max-h-96 rounded-lg border shadow-sm" scrollLabel="Historique du dossier">
      <TableHeader className="sticky top-0 z-10 bg-muted">
        <TableRow className="hover:bg-transparent">
          <TableHead className="font-semibold">Date d’enregistrement</TableHead>
          <TableHead className="font-semibold">Date de l’action</TableHead>
          <TableHead className="font-semibold">Étape</TableHead>
          <TableHead className="font-semibold">Utilisateur</TableHead>
          <TableHead className="font-semibold">Rôle</TableHead>
          <TableHead className="min-w-64 font-semibold">Action & détails</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {events.map((event, idx) => (
          <TableRow
            key={event.id}
            className={cn(idx % 2 === 0 ? 'bg-background' : 'bg-muted-subtle', 'hover:bg-muted-subtle transition-colors')}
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
                <StageBadge stage={event.stage as ProjectStage} />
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
                <blockquote className="mt-2 pl-2 border-l-2 border-primary-border italic text-muted-foreground text-xs">
                  {event.details}
                </blockquote>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  if (!canAccessHistory) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Historique des actions</CardTitle>
        <CardDescription>
          Un journal d’audit détaillé de toutes les actions et changements de statut pour ce projet.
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
              <EmptyState title="Aucun historique de projet." icon={FileText} />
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
              <EmptyState title="Aucun historique de marché." icon={Package} />
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
});
