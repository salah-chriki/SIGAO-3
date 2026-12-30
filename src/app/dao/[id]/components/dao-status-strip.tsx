'use client';

import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { differenceInCalendarDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Clock, Route } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { StatusStripBodySkeleton } from '@/components/ui/loading-skeletons/building-blocks';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { Project, User, UserRole } from '@/lib/types';
import { PROJECT_STAGES, STAGE_DISPLAY_NAMES, isClosedUnsuccessful } from '@/lib/organization';
import { StatusBadge, stageTones } from '@/components/ui/status-badge';
import { lastActivity, rulesFor, type TaskKind } from '@/lib/task-inbox';
import { CONTRACTED_LABEL, isContracted } from '@/lib/dao-follow-up';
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
  thresholdText,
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

/**
 * Is it late? The level, and the day it changes: a date answers « when », a count of days alone does not. The
 * thresholds behind the level are on the badge's tooltip (and on the Parcours page), not on every dossier.
 */
function Lateness({ hold }: { hold: Hold }) {
  if (hold.kind === 'legal')
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusBadge tone="neutral" icon={null} className="text-xs">
          Délai légal
        </StatusBadge>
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
      {/* « Délai de traitement »: the holder's wait against the stage's thresholds. « En retard » is kept for the
          Échéancier's planned dates, a different question */}
      <span className="sr-only">Délai de traitement :</span>
      <StatusBadge
        tone={hold.level === 'critical' ? 'danger' : hold.level === 'warning' ? 'warning' : 'success'}
        className="text-xs"
        title={thresholdText(hold)}
      >
        {LEVEL_LABELS[hold.level]}
      </StatusBadge>
      {next && <span className="text-muted-foreground">{next}</span>}
      {hold.provisionalHolidays && (
        <span className="w-full text-xs text-muted-foreground">
          Un jour férié provisoire compte dans ce délai : la date peut avancer d’un jour.
        </span>
      )}
    </span>
  );
}

/**
 * One holder of the dossier, on one line: who, doing what, since when, and whether that is late. The arrival date and
 * the calendar days are on hover: the working days are the unit every wait is judged in.
 */
function HolderRow({ hold, role }: { hold: Hold; role: string }) {
  const own = hold.party === role;
  const records = hold.recordedBy && !isRoleParty(hold.party) && hold.kind !== 'legal';
  return (
    // phones: one fact per line (separators would dangle at line ends); wider: one line, separated by dots
    <p className="flex flex-col items-start gap-x-2 gap-y-1 py-2 text-sm first:pt-0 last:pb-0 sm:flex-row sm:flex-wrap sm:items-center">
      <span className="break-words">
        <span className="text-muted-foreground">Chez </span>
        <span className={cn('font-semibold', own && 'text-primary-text')}>{holderName(hold, role)}</span>
        {/* « hors ONSSA » tells the others who the outside body is; the CE does not need it about itself */}
        {hold.kind === 'outside' && !own && <span className="text-muted-foreground"> (hors ONSSA)</span>}
      </span>
      <span aria-hidden="true" className="hidden text-muted-foreground sm:inline">
        ·
      </span>
      <span className="break-words">
        {hold.step}
        {records && (
          <span className="text-muted-foreground">
            {' '}
            (saisie {hold.recordedBy === role ? 'par vous' : `par le ${hold.recordedBy}`})
          </span>
        )}
      </span>
      <span aria-hidden="true" className="hidden text-muted-foreground sm:inline">
        ·
      </span>
      {hold.kind === 'legal' ? (
        <span>depuis le {formatDay(hold.since)}</span>
      ) : (
        <span title={`Arrivé le ${formatDay(hold.since)} · ${calendarDaysText(hold.calendarDays)}`}>
          depuis <span className="font-semibold tabular-nums">{workingDaysText(hold.workingDays)}</span>
        </span>
      )}
      <Lateness hold={hold} />
    </p>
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
      {/* while the dossier is open, its holder's wait says « since when »: the whole treatment is on the Parcours page */}
      {f.finished && f.totalWorkingDays != null && f.totalCalendarDays != null && (
        <div>
          <dt className="inline">Durée du traitement : </dt>
          <dd className="inline">
            {/* a duration, not a day: « aujourd'hui (0 jour) » read as nonsense for a same-day treatment */}
            {f.totalCalendarDays === 0
              ? 'moins d’un jour'
              : `${workingDaysText(f.totalWorkingDays)} (${calendarDaysText(f.totalCalendarDays)})`}
            {journey.returns > 0 && ` · ${journey.returns} retour${journey.returns > 1 ? 's' : ''} pour corrections`}
          </dd>
        </div>
      )}
      {!f.finished && journey.returns > 0 && (
        <div>
          <dt className="sr-only">Retours : </dt>
          <dd>
            {journey.returns} retour{journey.returns > 1 ? 's' : ''} pour corrections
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
  // the open tab goes along to the parcours page, whose « Retour au dossier » comes back to it
  const tab = useSearchParams()?.get('tab');
  // `undefined` while the journey loads, `null` if it failed: the history fallback only for a failure, or the strip
  // would show one answer (inbox rules, last activity) and then swap it for another (holders, waits, last action)
  const loading = journey === undefined;

  const stage = project.stage;
  const closed = stage === PROJECT_STAGES.CLOSED;
  const unsuccessful = closed && isClosedUnsuccessful(project.history);
  // every market has its ordre de service: the end of SIGAO's circuit, said as such (lib/dao-follow-up)
  const contracted = isContracted({ ...project, followUp: journey?.followUp ?? project.followUp });
  const contractedAt = journey?.followUp.contractedAt;
  const stageLabel = closed
    ? unsuccessful
      ? 'Infructueux'
      : 'Terminé'
    : contracted
      ? CONTRACTED_LABEL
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
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2">
        <h2 id="dao-status-heading" className="text-base font-semibold">
          Où en est le dossier
        </h2>
        <StatusBadge
          tone={unsuccessful ? 'danger' : contracted ? 'success' : (stage && stageTones[stage]) || 'neutral'}
          className="w-fit"
        >
          {stageLabel}
        </StatusBadge>
        {contracted && contractedAt && (
          <span className="text-sm text-muted-foreground">le {formatDay(contractedAt)}</span>
        )}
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
        {/* on a phone the arrival date and the link take a line each: their places, or the page would drop */}
        {loading && (
          <>
            <Skeleton variant="text" className="h-5 w-48 sm:hidden" />
            {canSeeJourney && <Skeleton className="ml-auto h-6 w-36 sm:hidden" />}
          </>
        )}
        {canSeeJourney && journey && journey.steps.length > 0 && (
          <TransitionLink
            href={`/dao/${project.id}/parcours${tab ? `?tab=${encodeURIComponent(tab)}` : ''}`}
            className="ml-auto inline-flex min-h-6 items-center gap-1 text-sm font-medium text-primary-text underline-offset-4 hover:underline"
          >
            <Route className="h-4 w-4" aria-hidden="true" />
            Voir le parcours
          </TransitionLink>
        )}
      </div>

      {loading ? (
        <div role="status" className="px-4 py-3">
          <span className="sr-only">Chargement du suivi du dossier…</span>
          <StatusStripBodySkeleton />
        </div>
      ) : (
        <div className="space-y-2 px-4 py-3">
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
                  {closed
                    ? 'Dossier clôturé : aucune action en attente.'
                    : contracted
                      ? 'Tous les marchés ont leur ordre de service : le dossier est contractualisé, le suivi dans SIGAO est terminé.'
                      : 'Aucune action en attente pour le moment.'}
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
              </p>
            )
          )}
        </div>
      )}
    </section>
  );
}
