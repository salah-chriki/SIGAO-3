
'use client';

import type { HistoryEvent, Project, Market } from '@/lib/types';
import { useMemo } from 'react';
import { addDays, format, differenceInDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CalendarClock, Package } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { cn } from '@/lib/utils';

interface ProvisionalTimelineProps {
  project: Project;
}

type Milestone = "Date d'ouverture" | "Date d'achèvement" | "Date d'approbation" | "Date de visa" | "Date de notification d'approbation" | "Date de commencement des travaux";

const MILESTONE_ACTION_MAP: Record<Milestone, string | null> = {
  "Date d'ouverture": HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS,
  "Date d'achèvement": HISTORY_ACTIONS.DEFINITIVE_JUDGEMENT,
  "Date d'approbation": HISTORY_ACTIONS.MARKET_APPROVED_SM,
  "Date de visa": HISTORY_ACTIONS.MARKET_VISA_SM,
  "Date de notification d'approbation": HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER,
  "Date de commencement des travaux": HISTORY_ACTIONS.SERVICE_ORDER_ISSUED
};

function findEventDate(history: HistoryEvent[], actionString: string | null, marketId: string): Date | null {
  if (!actionString) return null;
  const event = history.find(h => h.action.includes(actionString) && h.marketId === marketId);
  return event ? new Date(formatDateTime(event.actionDate ?? event.timestamp)) : null;
}

const getDelayBadge = (delay: number | null, plannedDate: Date | null, actualDate: Date | null) => {
  if (plannedDate === null) return <Badge variant="outline">Non Requis</Badge>;

  if (actualDate) {
    if (delay === null) return <Badge variant="secondary">Terminé</Badge>;
    if (delay < 0) return <Badge className="bg-chart-2/20 text-chart-2 border-chart-2/40">{`${Math.abs(delay)}j en avance`}</Badge>;
    if (delay === 0) return <Badge className="bg-chart-2/20 text-chart-2 border-chart-2/40">À temps</Badge>;
    if (delay > 0 && delay <= 7) return <Badge className="bg-chart-5/20 text-chart-5 border-chart-5/40">{`${delay}j de retard`}</Badge>;
    return <Badge variant="destructive">{`${delay}j de retard`}</Badge>;
  }

  const today = new Date();
  const diff = differenceInDays(plannedDate, today);

  if (diff < 0) {
    return <Badge variant="destructive">{`En retard de ${Math.abs(diff)} j`}</Badge>;
  }
  return <Badge variant="outline">{`Attendu`}</Badge>;
}

export function ProvisionalTimeline({ project }: ProvisionalTimelineProps) {
  // Filter out closed markets
  const markets = (project.markets || []).filter(m => m.stage !== 'CLOSED');

  // Build timeline for each market
  const marketTimelines = useMemo(() => {
    return markets.map(market => {
      const marketId = market.id || '';
      
      // Find the base date: when the market was established (definitive judgement with this marketId)
      // Or fall back to finding any first market history event
      const marketHistory = project.history.filter(h => h.marketId === marketId);
      const firstMarketEvent = marketHistory[0];
      const baseDate = firstMarketEvent ? new Date(formatDateTime(firstMarketEvent.actionDate ?? firstMarketEvent.timestamp)) : null;

      if (!baseDate) {
        return { market, timeline: null };
      }

      // Calculate visa requirement based on total awarded lots budget for this market
      const totalAwarded = market.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);
      const visaRequired = totalAwarded >= 1000000;
      const nbrJoursOuverture = totalAwarded < 2000000 ? 21 : 40;

      // Define the sequence of steps with their standard durations
      const steps: { label: Milestone; duration: number; actionKey: string | null; required: boolean }[] = [
        {
          label: "Date d'ouverture",
          duration: nbrJoursOuverture,
          actionKey: MILESTONE_ACTION_MAP["Date d'ouverture"],
          required: true
        },
        {
          label: "Date d'achèvement",
          duration: 15, // 15 days after opening
          actionKey: MILESTONE_ACTION_MAP["Date d'achèvement"],
          required: true
        },
        {
          label: "Date d'approbation",
          duration: 45, // 60 days after opening - 15 days for achevement = 45 days remaining
          actionKey: MILESTONE_ACTION_MAP["Date d'approbation"],
          required: true
        },
        {
          label: "Date de visa",
          duration: 20,
          actionKey: MILESTONE_ACTION_MAP["Date de visa"],
          required: visaRequired
        },
        {
          label: "Date de notification d'approbation",
          duration: 0, // Same day ideally
          actionKey: MILESTONE_ACTION_MAP["Date de notification d'approbation"],
          required: true
        },
        {
          label: "Date de commencement des travaux",
          duration: 20,
          actionKey: MILESTONE_ACTION_MAP["Date de commencement des travaux"],
          required: true
        }
      ];

      const timelineData: { label: string; plannedDate: Date | null; originalDate: Date | null; actualDate: Date | null }[] = [];
      let currentBaseline = baseDate;
      let theoreticalBaseline = baseDate;

      for (const step of steps) {
        if (!step.required) {
          timelineData.push({ label: step.label, plannedDate: null, originalDate: null, actualDate: null });
          continue;
        }

        const plannedDate = addDays(currentBaseline, step.duration);
        const originalDate = addDays(theoreticalBaseline, step.duration);
        const actualDate = findEventDate(project.history, step.actionKey, marketId);

        timelineData.push({ label: step.label, plannedDate, originalDate, actualDate });

        if (actualDate) {
          currentBaseline = actualDate;
        } else {
          currentBaseline = plannedDate;
        }
        theoreticalBaseline = originalDate;
      }

      return { market, timeline: timelineData };
    });
  }, [project, markets]);

  // Helper to get market reference
  const getMarketReference = (market: Market, index: number) => {
    if (market.reference) {
      return market.reference;
    }
    return `Marché ${index + 1} (référence non renseignée)`;
  };

  // Render timeline table for a market
  const renderTimelineTable = (timeline: { label: string; plannedDate: Date | null; originalDate: Date | null; actualDate: Date | null }[]) => (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="font-semibold">Étape Jalon</TableHead>
          <TableHead className="font-semibold">Date Estimée</TableHead>
          <TableHead className="font-semibold">Date Réelle</TableHead>
          <TableHead className="font-semibold text-right">Écart</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {timeline.map((item, idx) => {
          const delay = item.actualDate && item.plannedDate ? differenceInDays(item.actualDate, item.plannedDate) : null;
          return (
            <TableRow key={item.label} className={cn(idx % 2 === 0 ? 'bg-background' : 'bg-muted/30', 'hover:bg-muted/50 transition-colors')}>
              <TableCell className="font-medium text-sm">{item.label}</TableCell>
              <TableCell>
                {item.plannedDate ? (
                  <div className="flex flex-col">
                    <span className="text-sm">{format(item.plannedDate, "d MMMM yyyy", { locale: fr })}</span>
                    {item.originalDate && item.plannedDate.getTime() !== item.originalDate.getTime() && (
                      <span className="text-xs text-muted-foreground line-through">
                        {format(item.originalDate, "d MMM", { locale: fr })}
                      </span>
                    )}
                  </div>
                ) : <Badge variant="outline">Non Requis</Badge>}
              </TableCell>
              <TableCell className="text-sm">
                {item.actualDate ? format(item.actualDate, "d MMMM yyyy", { locale: fr }) : <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell className="text-right">
                {getDelayBadge(delay, item.plannedDate, item.actualDate)}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  );

  // No markets available
  if (markets.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Échéancier Prévisionnel</CardTitle>
          <CardDescription>
            Suivi des dates clés estimées pour chaque marché.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <Package className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
            <p className="text-muted-foreground">Aucun marché disponible.</p>
            <p className="text-muted-foreground text-sm mt-1">L'échéancier sera disponible après l'attribution des lots.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Échéancier Prévisionnel vs. Réel</CardTitle>
        <CardDescription>
          Comparaison des dates clés estimées et des dates réelles pour chaque marché.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Accordion type="multiple" defaultValue={markets.filter(m => m.id).map(m => m.id!)} className="space-y-3">
          {marketTimelines.map(({ market, timeline }, index) => (
            <AccordionItem key={market.id || index} value={market.id || `market-${index}`} className="border rounded-lg px-4">
              <AccordionTrigger className="hover:no-underline py-3">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-sm text-primary">{getMarketReference(market, index)}</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                {timeline ? (
                  <div className="border rounded-lg shadow-sm mb-2">
                    {renderTimelineTable(timeline)}
                  </div>
                ) : (
                  <div className="text-center py-8 border-2 border-dashed rounded-lg mb-2">
                    <CalendarClock className="h-8 w-8 mx-auto text-muted-foreground/50 mb-2" />
                    <p className="text-muted-foreground text-sm">L'échéancier sera disponible après le démarrage du processus de contractualisation.</p>
                  </div>
                )}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </CardContent>
    </Card>
  );
}