'use client';

import { useMemo } from 'react';
import { differenceInCalendarDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Clock, Route } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Project, User, UserRole } from '@/lib/types';
import { PROJECT_STAGES, STAGE_DISPLAY_NAMES, isClosedUnsuccessful } from '@/lib/organization';
import { StatusBadge, stageTones } from '@/components/ui/status-badge';
import { LONG_WAIT_DAYS, lastActivity, rulesFor, type TaskKind } from '@/lib/task-inbox';
import { getRoleFullName, getRoleLabel } from '@/lib/role-labels';
import { useJourney } from '@/components/shared/journey-context';
import { TransitionLink } from '@/components/shared/transition-link';
import { hasUserPermission } from '@/lib/user-permissions';
import {
  type Hold,
  type Journey,
  calendarDaysText,
  formatDay,
  isRoleParty,
  LEVEL_LABELS,
  workingDaysText,
} from '@/lib/follow-up';
import { actionLabel } from '@/lib/history-labels';

export interface StageOwner {
  role: UserRole;
  action: string;
  kind: TaskKind;
  note?: string;
}

/** Who has to act on the dossier now: the inbox rules (lib/task-inbox), so the page and the inboxes agree. */
export function currentOwners(project: Project): StageOwner[] {
  return rulesFor(project).map(rule => ({ ...rule, kind: rule.kind ?? 'action' }));
}

/** « Vous », the role's full name, or the outside body's label. */
function holderName(hold: Hold, role: string) {
  if (hold.party === role) return 'Vous';
  return isRoleParty(hold.party) ? getRoleFullName(hold.party) : hold.label;
}

/** Is it late? The level, and the day it changes: a date answers « when », a count of days alone does not. */
function Lateness({ hold }: { hold: Hold }) {
  if (hold.kind === 'legal')
    return (
      <span>
        <StatusBadge tone="neutral" icon={null} className="text-xs">
          Délai légal
        </StatusBadge>{' '}
        <span className="text-muted-foreground">
          {hold.until ? `ouverture des plis possible le ${formatDay(hold.until)}` : 'en cours'}
        </span>
      </span>
    );
  const next =
    hold.level === 'normal'
      ? hold.warningAt && `attente longue à partir du ${formatDay(hold.warningAt)}`
      : hold.level === 'warning'
        ? hold.criticalAt && `bloqué à partir du ${formatDay(hold.criticalAt)}`
        : hold.criticalAt && `depuis le ${formatDay(hold.criticalAt)}`;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <StatusBadge
        tone={hold.level === 'critical' ? 'danger' : hold.level === 'warning' ? 'warning' : 'success'}
        className="text-xs"
      >
        {LEVEL_LABELS[hold.level]}
      </StatusBadge>
      {next && <span className="text-muted-foreground">{next}</span>}
      <span className="block w-full text-xs text-muted-foreground">
        Seuils : {hold.warningDays} et {hold.criticalDays} j. ouvrés{hold.defaultThresholds ? ' (par défaut)' : ''}
        {hold.provisionalHolidays &&
          ' · un jour férié provisoire compte dans ce délai : la date peut avancer d’un jour'}
      </span>
    </span>
  );
}

/** One holder of the dossier: who, since when, and whether that is late. */
function HolderRow({ hold, role }: { hold: Hold; role: string }) {
  const records = hold.recordedBy && !isRoleParty(hold.party) && hold.kind !== 'legal';
  return (
    <dl className="grid gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">Chez</dt>
        <dd className="break-words">
          <span className={cn('font-semibold', hold.party === role && 'text-primary-text')}>
            {holderName(hold, role)}
          </span>
          {hold.kind === 'outside' && <span className="text-muted-foreground"> (hors ONSSA)</span>}
          <span className="block text-sm text-muted-foreground">{hold.step}</span>
          {records && (
            <span className="block text-xs text-muted-foreground">
              Saisie {hold.recordedBy === role ? 'par vous' : `par le ${hold.recordedBy}`}
            </span>
          )}
        </dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">Depuis</dt>
        <dd>
          {hold.kind === 'legal' ? (
            <span>le {formatDay(hold.since)}</span>
          ) : (
            <>
              <span className="font-semibold tabular-nums">{workingDaysText(hold.workingDays)}</span>
              <span className="block text-sm text-muted-foreground">
                le {formatDay(hold.since)} · {calendarDaysText(hold.calendarDays)}
              </span>
            </>
          )}
        </dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">En retard ?</dt>
        <dd className="text-sm">
          <Lateness hold={hold} />
        </dd>
      </div>
    </dl>
  );
}

/** The last recorded action and the whole treatment so far, under the holders. */
function JourneyFacts({ journey }: { journey: Journey }) {
  const f = journey.followUp;
  const last = journey.lastAction;
  // the same wording as the « Historique » tab (the stored action starts with its code)
  const lastName = last ? actionLabel(last.action) : null;
  return (
    <dl className="grid gap-x-6 gap-y-1 text-sm text-muted-foreground sm:grid-cols-2">
      {last && (
        <div>
          <dt className="inline">Dernière action : </dt>
          <dd className="inline break-words">
            {lastName}, le {formatDay(last.at)}
            {/* the account name often already says its service: the role only when it does not */}
            {last.userName &&
              ` par ${last.userName}${last.role && !last.userName.includes('(') ? ` (${getRoleLabel(last.role as UserRole)})` : ''}`}
          </dd>
        </div>
      )}
      {f.totalWorkingDays != null && f.totalCalendarDays != null && (
        <div>
          <dt className="inline">{f.finished ? 'Durée du traitement : ' : 'Traitement en cours depuis '}</dt>
          <dd className="inline">
            {workingDaysText(f.totalWorkingDays)} ({calendarDaysText(f.totalCalendarDays)})
            {journey.returns > 0 && ` · ${journey.returns} retour${journey.returns > 1 ? 's' : ''} pour corrections`}
          </dd>
        </div>
      )}
    </dl>
  );
}

/**
 * « Où en est le dossier » under the title, answering four questions in this order: at which stage, who holds it,
 * since when, and is that late (with the day it becomes so). Then what each role has to do (the inbox rules), the last
 * action and the whole treatment, and a link to the full « Parcours du dossier ». The holders and waits come from the
 * API (GET projects/{id}/journey, never recomputed here); until they arrive, or if they fail, the latest recorded
 * activity stands in.
 */
export function DaoStatusStrip({ project, user, now = new Date() }: { project: Project; user: User; now?: Date }) {
  const owners = useMemo(() => currentOwners(project), [project]);
  const since = useMemo(() => lastActivity(project), [project]);
  const journey = useJourney();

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

  const f = journey?.followUp;
  const holders = f && !f.finished ? f.holders : [];
  const canSeeJourney = user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory');

  return (
    <section
      aria-labelledby="dao-status-heading"
      className={cn('rounded-lg border bg-card', isMine && 'border-primary-border')}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3">
        <h2 id="dao-status-heading" className="text-base font-semibold">
          Où en est le dossier
        </h2>
        <StatusBadge tone={unsuccessful ? 'danger' : (stage && stageTones[stage]) || 'neutral'} className="w-fit">
          {stageLabel}
        </StatusBadge>
        {holders.length > 0 && owners.some(o => o.kind === 'correction') && (
          <Badge variant="destructive">Retourné pour corrections</Badge>
        )}
        {f?.stageEnteredAt && !f.finished && (
          <span className="text-sm text-muted-foreground">
            arrivé à l’étape le {formatDay(f.stageEnteredAt)}
            {f.stageEnteredInferred
              ? ' (date déduite de la dernière action)'
              : f.stageEnteredReconstructed
                ? ' (reconstitué)'
                : ''}
          </span>
        )}
        {canSeeJourney && journey && journey.steps.length > 0 && (
          <TransitionLink
            href={`/dao/${project.id}/parcours`}
            className="ml-auto inline-flex min-h-6 items-center gap-1 text-sm font-medium text-primary-text underline-offset-4 hover:underline"
          >
            <Route className="h-4 w-4" aria-hidden="true" />
            Voir le parcours
          </TransitionLink>
        )}
      </div>

      <div className="space-y-3 p-4">
        {holders.length > 0 && (
          <div className="divide-y">
            {holders.map(hold => (
              <HolderRow key={`${hold.party}:${hold.step}`} hold={hold} role={user.role} />
            ))}
          </div>
        )}

        {/* the holders already say who acts and what: the inbox rules stand in only without them */}
        {holders.length === 0 && (
          <ul className="space-y-1 text-sm">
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
                    <span className="font-semibold text-primary-text">À vous : {owner.action}</span>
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
        )}

        {journey ? (
          <JourneyFacts journey={journey} />
        ) : (
          since &&
          !closed && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Dernière activité le {format(since, 'd MMMM yyyy', { locale: fr })}
                {waitingDays !== undefined && waitingDays > 0 && ` (il y a ${waitingDays} j)`}
              </span>
              {waitingDays !== undefined && waitingDays >= LONG_WAIT_DAYS && owners.length > 0 && (
                <Badge variant="warning">Attente longue</Badge>
              )}
            </p>
          )
        )}
      </div>
    </section>
  );
}
