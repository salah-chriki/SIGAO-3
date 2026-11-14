'use client';

import { useMemo } from 'react';
import { CalendarClock, FileClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import { StatusBadge } from '@/components/ui/status-badge';
import { formatDateTime } from '@/lib/formatDateTime';
import { buildProjectSchedule } from '@/lib/project-timeline';
import type { Project, User } from '@/lib/types';
import { cn } from '@/lib/utils';

interface BiddingActionsProps {
  project: Project;
  user: User;
  /** Resolve to false when the call was not closed: the dialog then stays open. */
  handleEndBidding: (actionDate: Date) => unknown;
  /** For tests: the day the deadline is compared to */
  now?: Date;
}

/** The bid opening planned by the Échéancier (the first AO milestone, recorded by this very closing) */
export function plannedOpening(project: Project, now: Date = new Date()) {
  const opening = buildProjectSchedule(project, now).ao?.[0];
  if (!opening?.plannedDate || opening.actualDate) return null;
  return { date: opening.plannedDate, overdue: opening.status === 'overdue', days: Math.abs(opening.days ?? 0) };
}

export function BiddingActions({ project, handleEndBidding, now }: BiddingActionsProps) {
  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);
  const opening = useMemo(() => plannedOpening(project, now), [project, now]);

  return (
    <div className="space-y-4">
      {/* The date the closing is expected by, from the same schedule as the Échéancier tab */}
      {opening && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm',
            opening.overdue && 'border-warning-border border-l-4 border-l-warning bg-warning-subtle'
          )}
        >
          <p className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>
              Ouverture des plis prévue le{' '}
              <span className="font-semibold tabular-nums">{formatDateTime(opening.date, 'd MMMM yyyy')}</span>
            </span>
          </p>
          <StatusBadge tone={opening.overdue ? 'warning' : 'neutral'}>
            {opening.overdue
              ? `Dépassée de ${opening.days} j`
              : opening.days === 0
                ? 'Aujourd’hui'
                : `Dans ${opening.days} j`}
          </StatusBadge>
        </div>
      )}
      {/* The task and its consequence are the Action panel's title and "Et ensuite ?" */}
      <ActionDialogWithDate
        triggerButton={
          <Button>
            <FileClock aria-hidden="true" />
            Clôturer et passer à l’attribution
          </Button>
        }
        title="Clôturer l’appel d’offres ?"
        description="La période de soumission prend fin : plus aucune offre ne pourra être reçue. Le dossier passe à l’étape « Attribution »."
        onConfirm={date => handleEndBidding(date)}
        lastActionDate={lastActionDate}
        confirmButtonText="Clôturer l’appel d’offres"
      />
    </div>
  );
}
