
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

    const budget = project.dao.estimatedBudget;
    const nbrJoursOuverture = budget < 2000000 ? 21 : 40;
    
    const dateOuverture = addDays(launchDate, nbrJoursOuverture);
    const dateAchevement = addDays(dateOuverture, 15);
    const dateApprobation = addDays(dateOuverture, 60);

    const visaRequired = budget >= 1000000;
    const dateVisa = visaRequired ? addDays(dateApprobation, 20) : null;
    
    const dateNotification = dateVisa ?? dateApprobation;
    const dateCommencement = addDays(dateNotification, 20); // Simulating 10 days for signature + 10 for OS
    
    const actualDates: Record<Milestone, Date | null> = {
      "Date d'ouverture": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'ouverture"]),
      "Date d'achèvement": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'achèvement"]),
      "Date d'approbation": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'approbation"]),
      "Date de visa": findEventDate(project.history, MILESTONE_ACTION_MAP["Date de visa"]),
      "Date de notification d'approbation": findEventDate(project.history, MILESTONE_ACTION_MAP["Date de notification d'approbation"]),
      "Date de commencement des travaux": findEventDate(project.history, MILESTONE_ACTION_MAP["Date de commencement des travaux"]),
    }

    return [
      { label: "Date d'ouverture", plannedDate: dateOuverture, actualDate: actualDates["Date d'ouverture"] },
      { label: "Date d'achèvement", plannedDate: dateAchevement, actualDate: actualDates["Date d'achèvement"] },
      { label: "Date d'approbation", plannedDate: dateApprobation, actualDate: actualDates["Date d'approbation"] },
      { label: "Date de visa", plannedDate: dateVisa, actualDate: actualDates["Date de visa"] },
      { label: "Date de notification d'approbation", plannedDate: dateNotification, actualDate: actualDates["Date de notification d'approbation"] },
      { label: "Date de commencement des travaux", plannedDate: dateCommencement, actualDate: actualDates["Date de commencement des travaux"] },
    ];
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
                  {item.plannedDate ? format(item.plannedDate, "d MMMM yyyy", { locale: fr }) : <Badge variant="outline">Non Requis</Badge>}
                </TableCell>
                <TableCell>
                  {item.actualDate ? format(item.actualDate, "d MMMM yyyy", { locale: fr }) : '-'}
                </TableCell>
                <TableCell className="text-right">
                  {getDelayBadge(delay, item.plannedDate, item.actualDate)}
                </TableCell>
              </TableRow>
            )})}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
