'use client';

import { useMemo } from 'react';
import { differenceInCalendarDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Project, User, UserRole } from '@/lib/types';
import { PROJECT_STAGES, STAGE_DISPLAY_NAMES, isClosedUnsuccessful, stageVariantMap } from '@/lib/organization';
import { LONG_WAIT_DAYS, lastActivity, rulesFor, type TaskKind } from '@/lib/task-inbox';
import { getRoleLabel } from '@/lib/role-labels';

export interface StageOwner {
  role: UserRole;
  action: string;
  kind: TaskKind;
  note?: string;
}

/**
 * Who has to act on the dossier now: the inbox rules (lib/task-inbox), plus the two SM stages those rules don't
 * list (the tender period and the award), so the page never says "no action" while the SM holds the dossier.
 */
export function currentOwners(project: Project): StageOwner[] {
  const owners = rulesFor(project).map(rule => ({ ...rule, kind: rule.kind ?? 'action' }));
  if (owners.length > 0) return owners;
  switch (project.stage) {
    case PROJECT_STAGES.TENDERING:
      return [{ role: 'SM', action: "Clôturer l'appel d'offres et passer à l'attribution", kind: 'action' }];
    case PROJECT_STAGES.AWARDING:
      return [{ role: 'SM', action: 'Attribuer les lots', kind: 'action' }];
    default:
      return [];
  }
}

/**
 * The line under the title that answers "where is this dossier and whose turn is it": the stage, who has to act and
 * what, and how long it has waited since the last recorded activity.
 */
export function DaoStatusStrip({ project, user, now = new Date() }: { project: Project; user: User; now?: Date }) {
  const owners = useMemo(() => currentOwners(project), [project]);
  const since = useMemo(() => lastActivity(project), [project]);

  const stage = project.stage;
  const closed = stage === PROJECT_STAGES.CLOSED;
  const unsuccessful = closed && isClosedUnsuccessful(project.history);
  const stageLabel = closed
    ? unsuccessful
      ? 'Infructueux'
      : 'Terminé'
    : stage
      ? STAGE_DISPLAY_NAMES[stage] || stage
      : 'Étape inconnue';
  const waitingDays = since ? Math.max(0, differenceInCalendarDays(now, since)) : undefined;
  const isMine = owners.some(owner => owner.role === user.role);

  return (
    <section
      aria-labelledby="dao-status-heading"
      className={cn(
        'flex flex-col gap-3 rounded-lg border bg-card p-4 md:flex-row md:items-start md:justify-between md:gap-6',
        isMine && 'border-primary/50 bg-primary/5'
      )}
    >
      <h2 id="dao-status-heading" className="sr-only">
        Statut du dossier
      </h2>
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <Badge
          variant={unsuccessful ? 'destructive' : (stage && stageVariantMap[stage]) || 'secondary'}
          className="w-fit shrink-0"
        >
          {stageLabel}
        </Badge>
        <ul className="min-w-0 space-y-1 text-sm">
          {owners.length === 0 && (
            <li className="text-muted-foreground">
              {closed ? 'Dossier clôturé : aucune action en attente.' : 'Aucune action en attente pour le moment.'}
            </li>
          )}
          {owners.map(owner => {
            const mine = owner.role === user.role;
            return (
              <li key={`${owner.role}:${owner.action}`} className="break-words">
                {owner.kind === 'correction' && (
                  <Badge variant="destructive" className="mr-2 align-middle">
                    Retourné pour corrections
                  </Badge>
                )}
                {mine ? (
                  <span className="font-semibold text-primary">À vous : {owner.action}</span>
                ) : (
                  <span>
                    <span className="text-muted-foreground">En attente de </span>
                    <span className="font-semibold">{getRoleLabel(owner.role)}</span>
                    <span className="text-muted-foreground"> : </span>
                    {owner.action}
                  </span>
                )}
                {owner.note && <span className="block text-xs text-muted-foreground">{owner.note}</span>}
              </li>
            );
          })}
        </ul>
      </div>
      {since && !closed && (
        <p className="flex shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Dernière activité le {format(since, 'd MMMM yyyy', { locale: fr })}
            {waitingDays !== undefined && waitingDays > 0 && ` (il y a ${waitingDays} j)`}
          </span>
          {waitingDays !== undefined && waitingDays >= LONG_WAIT_DAYS && owners.length > 0 && (
            <Badge variant="warning">Attente longue</Badge>
          )}
        </p>
      )}
    </section>
  );
}
