'use client';

import type { Project, Market } from '@/lib/types';
import { useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarClock, FileText, Package } from 'lucide-react';
import { formatDateTime } from '@/lib/formatDateTime';
import { getProjectLaunchDateInfo } from '@/lib/launch-date';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { TimelineTable, type TimelineItem } from '@/components/shared/timeline-table';
import { calculateTimelineDates } from '@/lib/timeline-logic';
import {
  AO_MILESTONE_ACTION_MAP,
  MARKET_MILESTONE_ACTION_MAP,
  findEventDateForAo,
  findEventDateForMarket,
  processTimelineSteps,
  getMarketBudget,
} from '@/lib/milestone-utils';

interface ProvisionalTimelineProps {
  project: Project;
}

export function ProvisionalTimeline({ project }: ProvisionalTimelineProps) {
  // Filter out closed markets
  const markets = (project.markets || []).filter(m => m.stage !== 'CLOSED');

  const { launchDate, fromCeValidation } = useMemo(
    () => getProjectLaunchDateInfo(project),
    [project.history, project.dao.expectedLaunchDate]
  );

  // Calculate total budget for AO-level calculations
  const totalBudget = project.dao.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);

  // Build AO-level timeline (first two steps)
  const { items: aoItems, finalDelay: aoDelay } = useMemo(() => {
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
  }, [project, totalBudget, launchDate]);

  // Build timeline for each market (remaining steps)
  const marketTimelines = useMemo(() => {
    if (!aoItems) return []; // Don't process markets if AO timeline isn't ready

    return markets.map(market => {
      const marketId = market.id || '';

      if (!launchDate) return { market, timeline: null };

      // Calculate budget for this specific market (awarded bid if available, else estimation)
      const marketBudget = getMarketBudget(market.lots);

      const dates = calculateTimelineDates(launchDate, totalBudget, marketBudget);

      const initialSteps: TimelineItem[] = [
        {
          label: "Date d'approbation",
          plannedDate: dates.dateApprobation,
          actualDate: findEventDateForMarket(
            project.history,
            MARKET_MILESTONE_ACTION_MAP["Date d'approbation"],
            marketId
          ),
        },
        {
          label: 'Date de visa',
          plannedDate: dates.dateVisa,
          actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP['Date de visa'], marketId),
        },
        {
          label: "Date de notification d'approbation",
          plannedDate: dates.dateNotification,
          actualDate: findEventDateForMarket(
            project.history,
            MARKET_MILESTONE_ACTION_MAP["Date de notification d'approbation"],
            marketId
          ),
        },
        {
          label: "Date d'enregistrement du marché",
          plannedDate: dates.dateEnregistrement,
          actualDate: findEventDateForMarket(
            project.history,
            MARKET_MILESTONE_ACTION_MAP["Date d'enregistrement du marché"],
            marketId
          ),
        },
        {
          label: 'Date de commencement des travaux',
          plannedDate: dates.dateCommencement,
          actualDate: findEventDateForMarket(
            project.history,
            MARKET_MILESTONE_ACTION_MAP['Date de commencement des travaux'],
            marketId
          ),
        },
      ];

      // Pass the final delay from the AO phase as the initial delay for the market phase
      const { items: processedMarketSteps } = processTimelineSteps(initialSteps, aoDelay);

      return { market, timeline: processedMarketSteps };
    });
  }, [project, markets, totalBudget, aoItems, aoDelay, launchDate]);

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
          <CardDescription>Suivi des dates clés estimées pour l'appel d'offres et les marchés.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <CalendarClock className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
            <p className="text-muted-foreground">Aucune date de lancement prévue.</p>
            <p className="text-muted-foreground text-sm mt-1">
              L'échéancier sera disponible après la définition de la date de lancement.
            </p>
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
            <p className="text-xs text-muted-foreground">
              {fromCeValidation ? 'Date de validation CE' : 'Date de lancement prévue'}
            </p>
            <p className="text-sm font-medium">{launchDate ? formatDateTime(launchDate, 'd MMMM yyyy') : '-'}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Accordion
          type="multiple"
          defaultValue={['ao', ...markets.filter(m => m.id).map(m => m.id!)]}
          className="space-y-3"
        >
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
                <Accordion
                  type="multiple"
                  defaultValue={markets.filter(m => m.id).map(m => m.id!)}
                  className="space-y-3"
                >
                  {marketTimelines.map(({ market, timeline }, index) => (
                    <AccordionItem
                      key={market.id || index}
                      value={market.id || `market-${index}`}
                      className="border rounded-lg px-4 bg-muted/20"
                    >
                      <AccordionTrigger className="hover:no-underline py-3">
                        <div className="flex items-center gap-2">
                          <Package className="h-4 w-4 text-primary" />
                          <span className="font-semibold text-sm text-primary">
                            {getMarketReference(market, index)}
                          </span>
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
                            <p className="text-muted-foreground text-sm">
                              L'échéancier sera disponible après le démarrage du processus de contractualisation.
                            </p>
                          </div>
                        )}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              ) : (
                <div className="text-center py-8 border-2 border-dashed rounded-lg">
                  <Package className="h-8 w-8 mx-auto text-muted-foreground/50 mb-2" />
                  <p className="text-muted-foreground text-sm">
                    Les marchés seront affichés après l'attribution des lots.
                  </p>
                </div>
              )}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}
