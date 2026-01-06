
'use client';

import type { HistoryEvent, Project, Market } from '@/lib/types';
import { useMemo } from 'react';
import { addDays, differenceInDays } from 'date-fns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CalendarClock, FileText, Package } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { cn } from '@/lib/utils';

interface ProvisionalTimelineProps {
  project: Project;
}

// AO-level milestones (before market creation)
type AoMilestone = "Date d'ouverture" | "Date d'achèvement";

// Market-level milestones (per market)
type MarketMilestone = "Date d'approbation" | "Date de visa" | "Date de notification d'approbation" | "Date d'enregistrement du marché" | "Date de commencement des travaux";

const AO_MILESTONE_ACTION_MAP: Record<AoMilestone, string | null> = {
  "Date d'ouverture": HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS,
  "Date d'achèvement": HISTORY_ACTIONS.DEFINITIVE_JUDGEMENT,
};

const MARKET_MILESTONE_ACTION_MAP: Record<MarketMilestone, string | null> = {
  "Date d'approbation": HISTORY_ACTIONS.MARKET_APPROVED_SM,
  "Date de visa": HISTORY_ACTIONS.MARKET_VISA_SM,
  "Date de notification d'approbation": HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER,
  "Date d'enregistrement du marché": HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED,
  "Date de commencement des travaux": HISTORY_ACTIONS.SERVICE_ORDER_ISSUED
};

function findEventDateForAo(history: HistoryEvent[], actionString: string | null): Date | null {
  if (!actionString) return null;
  const event = history.find(h => h.action.includes(actionString));
  return event ? new Date(formatDateTime(event.actionDate ?? event.timestamp)) : null;
}

function findEventDateForMarket(history: HistoryEvent[], actionString: string | null, marketId: string): Date | null {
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

  // Calculate total budget for AO-level calculations
  const totalBudget = project.dao.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);
  const nbrJoursOuverture = totalBudget < 2000000 ? 21 : 40;

  // Build AO-level timeline (first two steps)
  const aoTimeline = useMemo(() => {
    const launchDate = project.dao.expectedLaunchDate ? new Date(formatDateTime(project.dao.expectedLaunchDate)) : null;

    if (!launchDate) return null;

    const steps: { label: AoMilestone; duration: number; actionKey: string | null }[] = [
      {
        label: "Date d'ouverture",
        duration: nbrJoursOuverture,
        actionKey: AO_MILESTONE_ACTION_MAP["Date d'ouverture"],
      },
      {
        label: "Date d'achèvement",
        duration: 15,
        actionKey: AO_MILESTONE_ACTION_MAP["Date d'achèvement"],
      },
    ];

    const timelineData: { label: string; plannedDate: Date | null; originalDate: Date | null; actualDate: Date | null }[] = [];
    let currentBaseline = launchDate;
    let theoreticalBaseline = launchDate;

    for (const step of steps) {
      const plannedDate = addDays(currentBaseline, step.duration);
      const originalDate = addDays(theoreticalBaseline, step.duration);
      const actualDate = findEventDateForAo(project.history, step.actionKey);

      timelineData.push({ label: step.label, plannedDate, originalDate, actualDate });

      if (actualDate) {
        currentBaseline = actualDate;
      } else {
        currentBaseline = plannedDate;
      }
      theoreticalBaseline = originalDate;
    }

    return timelineData;
  }, [project, nbrJoursOuverture]);

  // Build timeline for each market (remaining steps)
  const marketTimelines = useMemo(() => {
    return markets.map(market => {
      const marketId = market.id || '';

      // Find the base date for market: the definitive judgement date (Achèvement)
      // If no market events exist yet, we use the AO's completion date as the baseline
      const achevementStep = aoTimeline.find(s => s.label === "Date d'achèvement");
      const marketBaseDate = achevementStep?.actualDate || achevementStep?.plannedDate;
      const theoreticalBaseDate = achevementStep?.originalDate;

      if (!marketBaseDate || !theoreticalBaseDate) {
        return { market, timeline: null };
      }

      // Calculate visa requirement based on total lots budget for this market (estimation)
      const totalEstimation = market.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);
      const visaRequired = totalEstimation >= 1000000;

      // Logic for market-level steps (follows specific formulas provided)
      const timelineData: { label: string; plannedDate: Date | null; originalDate: Date | null; actualDate: Date | null }[] = [];

      // 1. Approbation (Always ouverture + 60 = achèvement + 45)
      const approbationOriginal = addDays(theoreticalBaseDate, 45);
      const approbationPlanned = addDays(marketBaseDate, 45);
      const approbationActual = findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date d'approbation"], marketId);
      timelineData.push({ label: "Date d'approbation", plannedDate: approbationPlanned, originalDate: approbationOriginal, actualDate: approbationActual });

      // 2. Visa (Achèvement + 20 if >= 1M)
      let visaPlanned: Date | null = null;
      let visaOriginal: Date | null = null;
      let visaActual: Date | null = null;
      if (visaRequired) {
        visaOriginal = addDays(theoreticalBaseDate, 20);
        visaPlanned = addDays(marketBaseDate, 20);
        visaActual = findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date de visa"], marketId);
      }
      timelineData.push({ label: "Date de visa", plannedDate: visaPlanned, originalDate: visaOriginal, actualDate: visaActual });

      // 3. Notification (Approbation if < 1M, Visa if >= 1M)
      const notificationOriginal = visaRequired ? visaOriginal : approbationOriginal;
      // Rolling baseline for notification
      const notificationBaseline = (visaRequired ? (visaActual || visaPlanned) : (approbationActual || approbationPlanned))!;
      const notificationPlanned = notificationBaseline;
      const notificationActual = findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date de notification d'approbation"], marketId);
      timelineData.push({ label: "Date de notification d'approbation", plannedDate: notificationPlanned, originalDate: notificationOriginal, actualDate: notificationActual });

      // 4. Enregistrement (Notification + 10)
      const enregistrementBaseline = notificationActual || notificationPlanned;
      const enregistrementOriginal = addDays(notificationOriginal!, 10);
      const enregistrementPlanned = addDays(enregistrementBaseline, 10);
      const enregistrementActual = findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date d'enregistrement du marché"], marketId);
      timelineData.push({ label: "Date d'enregistrement du marché", plannedDate: enregistrementPlanned, originalDate: enregistrementOriginal, actualDate: enregistrementActual });

      // 5. Commencement (Enregistrement + 20 = Old Notification + 30, which is Old Commencement + 10)
      const commencementBaseline = enregistrementActual || enregistrementPlanned;
      const commencementOriginal = addDays(enregistrementOriginal, 20);
      const commencementPlanned = addDays(commencementBaseline, 20);
      const commencementActual = findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date de commencement des travaux"], marketId);
      timelineData.push({ label: "Date de commencement des travaux", plannedDate: commencementPlanned, originalDate: commencementOriginal, actualDate: commencementActual });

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

  // Render timeline table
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
                    <span className="text-sm">{formatDateTime(item.plannedDate, "d MMMM yyyy")}</span>
                    {item.originalDate && item.plannedDate.getTime() !== item.originalDate.getTime() && (
                      <span className="text-xs text-muted-foreground line-through">
                        {formatDateTime(item.originalDate, "d MMM")}
                      </span>
                    )}
                  </div>
                ) : <Badge variant="outline">Non Requis</Badge>}
              </TableCell>
              <TableCell className="text-sm">
                {item.actualDate ? formatDateTime(item.actualDate, "d MMMM yyyy") : <span className="text-muted-foreground">—</span>}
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

  // No launch date available
  if (!aoTimeline) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Échéancier Prévisionnel</CardTitle>
          <CardDescription>
            Suivi des dates clés estimées pour l'appel d'offres et les marchés.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <CalendarClock className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
            <p className="text-muted-foreground">Aucune date de lancement prévue.</p>
            <p className="text-muted-foreground text-sm mt-1">L'échéancier sera disponible après la définition de la date de lancement.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Échéancier Prévisionnel vs. Réel</CardTitle>
            <CardDescription>
              Comparaison des dates clés estimées et des dates réelles pour l'appel d'offres et les marchés.
            </CardDescription>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Date de lancement prévue</p>
            <p className="text-sm font-medium">{formatDateTime(project.dao.expectedLaunchDate!, "d MMMM yyyy")}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Accordion type="multiple" defaultValue={['ao', ...markets.filter(m => m.id).map(m => m.id!)]} className="space-y-3">
          {/* AO-level timeline with nested markets */}
          <AccordionItem value="ao" className="border rounded-lg px-4">
            <AccordionTrigger className="hover:no-underline py-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <span className="font-semibold text-sm text-primary">Appel d'Offres</span>
              </div>
            </AccordionTrigger>
            <AccordionContent className="space-y-4">
              {/* AO milestones table */}
              <div className="border rounded-lg shadow-sm">
                {renderTimelineTable(aoTimeline)}
              </div>

              {/* Market-level timelines nested inside AO */}
              {markets.length > 0 ? (
                <Accordion type="multiple" defaultValue={markets.filter(m => m.id).map(m => m.id!)} className="space-y-3">
                  {marketTimelines.map(({ market, timeline }, index) => (
                    <AccordionItem key={market.id || index} value={market.id || `market-${index}`} className="border rounded-lg px-4 bg-muted/20">
                      <AccordionTrigger className="hover:no-underline py-3">
                        <div className="flex items-center gap-2">
                          <Package className="h-4 w-4 text-primary" />
                          <span className="font-semibold text-sm text-primary">{getMarketReference(market, index)}</span>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent>
                        {timeline ? (
                          <div className="border rounded-lg shadow-sm mb-2 bg-background">
                            {renderTimelineTable(timeline)}
                          </div>
                        ) : (
                          <div className="text-center py-8 border-2 border-dashed rounded-lg mb-2 bg-background">
                            <CalendarClock className="h-8 w-8 mx-auto text-muted-foreground/50 mb-2" />
                            <p className="text-muted-foreground text-sm">L'échéancier sera disponible après le démarrage du processus de contractualisation.</p>
                          </div>
                        )}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              ) : (
                <div className="text-center py-8 border-2 border-dashed rounded-lg">
                  <Package className="h-8 w-8 mx-auto text-muted-foreground/50 mb-2" />
                  <p className="text-muted-foreground text-sm">Les marchés seront affichés après l'attribution des lots.</p>
                </div>
              )}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}