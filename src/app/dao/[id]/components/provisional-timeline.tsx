
'use client';

import type { HistoryEvent, Project, Market } from '@/lib/types';
import { useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarClock, FileText, Package } from 'lucide-react';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { addDays, differenceInDays } from 'date-fns'; // Added imports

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



import { TimelineTable, type TimelineItem } from '@/components/shared/timeline-table';
import { calculateTimelineDates, type TimelineDates } from '@/lib/timeline-logic';


export function ProvisionalTimeline({ project }: ProvisionalTimelineProps) {
  // Filter out closed markets
  const markets = (project.markets || []).filter(m => m.stage !== 'CLOSED');

  // Calculate total budget for AO-level calculations
  const totalBudget = project.dao.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);

  // Helper to process steps and shift dates
  const processTimelineSteps = (steps: TimelineItem[], initialDelay: number = 0) => {
    let currentDelay = initialDelay;

    const processedSteps = steps.map(step => {
      // If we have a planned date, shift it by the accumulated delay
      const adjustedPlannedDate = step.plannedDate
        ? addDays(step.plannedDate, currentDelay)
        : null;

      // If we have an actual date, recalculate the delay for future steps
      // New Delay = Actual Date - (Original Planned Date + Any Previous Delay)
      // Which simplifies to: New Delay = Actual Date - Adjusted Planned Date
      // Wait, actually:
      // If a step is delayed by X days from its *original* plan, future steps should be shifted by X.
      // If we have an actual date, that becomes the new anchor.
      // The shift for the *next* step should be: (Actual Date - Adjusted Planned Date) + Current Delay
      // NO, simpler:
      // The shift for the next step is just (Actual Date - Original Date).
      // BUT, original dates are relative to each other.
      // Let's think:
      // AdjustedPlanned = OriginalPlanned + CurrentDelay.
      // If Actual exists:
      //   NextDelay = Actual - OriginalPlanned?
      //   Example: Planned 10th. Delay +2. Adjusted 12th.
      //   Actual is 15th.
      //   This clear means we are 5 days late relative to Original Plan.
      //   So NextDelay should be 5.
      //   Calculation: Actual (15) - OriginalPlanned (10) = 5. Correct.
      //   Calculation: (Actual (15) - Adjusted (12)) + CurrentDelay (2) = 3 + 2 = 5. Correct.

      if (step.actualDate && step.plannedDate) {
        const diffFromOriginal = differenceInDays(step.actualDate, step.plannedDate);
        // Only update delay if it increases? Or always update?
        // "apply this same time shift" implies we just take the latest deviation.
        currentDelay = diffFromOriginal;
      }

      return {
        ...step,
        plannedDate: adjustedPlannedDate
      };
    });

    return { items: processedSteps, finalDelay: currentDelay };
  };

  // Build AO-level timeline (first two steps)
  const { items: aoItems, finalDelay: aoDelay } = useMemo(() => {
    const launchDate = project.dao.expectedLaunchDate ? new Date(formatDateTime(project.dao.expectedLaunchDate)) : null;
    if (!launchDate) return { items: null, finalDelay: 0 };

    const dates = calculateTimelineDates(launchDate, totalBudget, 0);

    const initialSteps: TimelineItem[] = [
      {
        label: "Date d'ouverture",
        plannedDate: dates.dateOuverture,
        actualDate: findEventDateForAo(project.history, AO_MILESTONE_ACTION_MAP["Date d'ouverture"]),
      },
      {
        label: "Date d'achèvement",
        plannedDate: dates.dateAchevement,
        actualDate: findEventDateForAo(project.history, AO_MILESTONE_ACTION_MAP["Date d'achèvement"]),
      },
    ];

    return processTimelineSteps(initialSteps, 0);
  }, [project, totalBudget]);

  // Build timeline for each market (remaining steps)
  const marketTimelines = useMemo(() => {
    if (!aoItems) return []; // Don't process markets if AO timeline isn't ready

    return markets.map(market => {
      const marketId = market.id || '';
      const launchDate = project.dao.expectedLaunchDate ? new Date(formatDateTime(project.dao.expectedLaunchDate)) : null;

      if (!launchDate) return { market, timeline: null };

      // Calculate estimation for this specific market
      const marketEstimation = market.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);

      const dates = calculateTimelineDates(launchDate, totalBudget, marketEstimation);

      const initialSteps: TimelineItem[] = [
        {
          label: "Date d'approbation",
          plannedDate: dates.dateApprobation,
          actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date d'approbation"], marketId)
        },
        {
          label: "Date de visa",
          plannedDate: dates.dateVisa,
          actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date de visa"], marketId)
        },
        {
          label: "Date de notification d'approbation",
          plannedDate: dates.dateNotification,
          actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date de notification d'approbation"], marketId)
        },
        {
          label: "Date d'enregistrement du marché",
          plannedDate: dates.dateEnregistrement,
          actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date d'enregistrement du marché"], marketId)
        },
        {
          label: "Date de commencement des travaux",
          plannedDate: dates.dateCommencement,
          actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date de commencement des travaux"], marketId)
        },
      ];

      // Pass the final delay from the AO phase as the initial delay for the market phase
      const { items: processedMarketSteps } = processTimelineSteps(initialSteps, aoDelay);

      return { market, timeline: processedMarketSteps };
    });
  }, [project, markets, totalBudget, aoItems, aoDelay]);

  // Helper to get market reference
  const getMarketReference = (market: Market, index: number) => {
    if (market.reference) {
      return market.reference;
    }
    return `Marché ${index + 1} (référence non renseignée)`;
  };

  // No launch date available
  if (!aoItems) {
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
                <TimelineTable items={aoItems} />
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
                            <TimelineTable items={timeline} />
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