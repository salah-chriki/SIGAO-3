
'use client';

import type { HistoryEvent, Project } from '@/lib/types';
import { useMemo } from 'react';
import { addDays, format, differenceInDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CalendarClock } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';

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

function findEventDate(history: HistoryEvent[], actionString: string | null): Date | null {
  if (!actionString) return null;
  const event = history.find(h => h.action.includes(actionString));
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
  const timeline = useMemo(() => {
    const launchDate = project.dao.expectedLaunchDate ? new Date(formatDateTime(project.dao.expectedLaunchDate)) : null;
    if (!launchDate) return null;

    const budget = project.dao.estimatedBudget || 0;
    const nbrJoursOuverture = budget < 2000000 ? 21 : 40;
    const visaRequired = budget >= 1000000;

    // Define the sequence of steps with their standard durations
    const steps: { label: Milestone; duration: number; actionKey: string | null; required?: boolean }[] = [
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
    let currentBaseline = launchDate;
    let theoreticalBaseline = launchDate;

    for (const step of steps) {
      if (!step.required) {
        timelineData.push({ label: step.label, plannedDate: null, originalDate: null, actualDate: null });
        continue;
      }

      // Calculate adjusted planned date using the dynamic currentBaseline
      const plannedDate = addDays(currentBaseline, step.duration);

      // Calculate original theoretical date using the static theoreticalBaseline
      const originalDate = addDays(theoreticalBaseline, step.duration);

      const actualDate = findEventDate(project.history, step.actionKey);

      timelineData.push({ label: step.label, plannedDate, originalDate, actualDate });

      // Update baselines for the NEXT step

      // 1. Adjusted Logic: If this step is completed, the next step starts from ACTUAL.
      // Else it starts from the ADJUSTED PLANNED.
      if (actualDate) {
        currentBaseline = actualDate;
      } else {
        currentBaseline = plannedDate;
      }

      // 2. Original Logic: Always assumes the previous step finished on its PLANNED date.
      theoreticalBaseline = originalDate;
    }

    return timelineData;
  }, [project]);

  if (!project.dao.expectedLaunchDate) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Échéancier Prévisionnel</CardTitle>
          <CardDescription>
            Calcul des dates clés estimées pour le déroulement du projet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert>
            <CalendarClock className="h-4 w-4" />
            <AlertTitle>En attente de date</AlertTitle>
            <AlertDescription>
              L'échéancier sera calculé une fois que la "Date prévue pour le lancement" sera définie lors de la création du DAO.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  if (!timeline) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Échéancier Prévisionnel vs. Réel</CardTitle>
        <CardDescription>
          Comparaison des dates clés estimées et des dates réelles du projet, basé sur la date de lancement prévue du {formatDateTime(project.dao.expectedLaunchDate, "d MMMM yyyy")}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Étape Jalon</TableHead>
              <TableHead>Date Estimée</TableHead>
              <TableHead>Date Réelle</TableHead>
              <TableHead className="text-right">Écart</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {timeline.map((item) => {
              const delay = item.actualDate && item.plannedDate ? differenceInDays(item.actualDate, item.plannedDate) : null;
              return (
                <TableRow key={item.label}>
                  <TableCell className="font-medium">{item.label}</TableCell>
                  <TableCell>
                    {item.plannedDate ? (
                      <div className="flex flex-col">
                        <span>{format(item.plannedDate, "d MMMM yyyy", { locale: fr })}</span>
                        {item.originalDate && item.plannedDate.getTime() !== item.originalDate.getTime() && (
                          <span className="text-xs text-muted-foreground line-through">
                            {format(item.originalDate, "d MMM", { locale: fr })}
                          </span>
                        )}
                      </div>
                    ) : <Badge variant="outline">Non Requis</Badge>}
                  </TableCell>
                  <TableCell>
                    {item.actualDate ? format(item.actualDate, "d MMMM yyyy", { locale: fr }) : '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    {getDelayBadge(delay, item.plannedDate, item.actualDate)}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
