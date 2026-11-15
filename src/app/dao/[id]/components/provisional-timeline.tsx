'use client';

import type { Project } from '@/lib/types';
import { useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertTriangle, CalendarClock, CheckCircle2, Circle, MinusCircle, Package } from 'lucide-react';
import { formatDateTime } from '@/lib/formatDateTime';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils';
import {
  SLIGHT_DELAY_DAYS,
  allMilestones,
  buildProjectSchedule,
  type MilestoneStatus,
  type ScheduleMilestone,
} from '@/lib/project-timeline';

interface ProvisionalTimelineProps {
  project: Project;
}

const DATE = 'd MMMM yyyy';
const days = (n: number) => `${n} j`;

/** The milestone's status as one badge: tone + icon + words (colour is never the only cue) */
function statusOf(milestone: ScheduleMilestone): { tone: StatusTone; text: string } {
  const n = Math.abs(milestone.days ?? 0);
  const map: Record<MilestoneStatus, () => { tone: StatusTone; text: string }> = {
    not_required: () => ({ tone: 'neutral', text: 'Non requis' }),
    done_on_time: () => ({ tone: 'success', text: 'À temps' }),
    done_early: () => ({ tone: 'success', text: `${days(n)} d’avance` }),
    done_late: () => ({ tone: n > SLIGHT_DELAY_DAYS ? 'danger' : 'warning', text: `${days(n)} de retard` }),
    overdue: () => ({ tone: 'danger', text: `En retard de ${days(n)}` }),
    upcoming: () => ({ tone: 'neutral', text: n === 0 ? 'Prévu aujourd’hui' : `Dans ${days(n)}` }),
  };
  return map[milestone.status]();
}

function MilestoneMarker({ status }: { status: MilestoneStatus }) {
  const common = 'h-5 w-5 shrink-0';
  if (status === 'not_required')
    return <MinusCircle className={cn(common, 'text-muted-foreground')} aria-hidden="true" />;
  if (status === 'overdue') return <AlertTriangle className={cn(common, 'text-destructive')} aria-hidden="true" />;
  if (status === 'upcoming') return <Circle className={cn(common, 'text-muted-foreground')} aria-hidden="true" />;
  return <CheckCircle2 className={cn(common, 'text-success')} aria-hidden="true" />;
}

const ROW =
  'grid gap-x-4 gap-y-1 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(9rem,auto)] md:items-center';

/**
 * One list per section (the AO, then each market). On wide screens it reads as a table (column headers above); on a
 * phone each milestone stacks, with "Prévu" / "Réel" spelled out, so nothing scrolls sideways.
 */
function MilestoneList({ milestones, label }: { milestones: ScheduleMilestone[]; label: string }) {
  const nextIndex = milestones.findIndex(m => m.status !== 'not_required' && !m.actualDate);
  return (
    <div className="rounded-md border">
      <div
        className={cn(ROW, 'hidden border-b bg-muted px-4 py-2 text-xs font-semibold text-muted-foreground md:grid')}
        aria-hidden="true"
      >
        <span className="pl-8">Jalon</span>
        <span>Prévu</span>
        <span>Réel</span>
        <span className="text-right">Délai</span>
      </div>
      <ol aria-label={label} className="divide-y">
        {milestones.map((milestone, index) => {
          const status = statusOf(milestone);
          // The first milestone still to reach on this track: what the dossier is working towards now
          const isNext = index === nextIndex;
          const shifted =
            milestone.plannedDate &&
            milestone.originalDate &&
            formatDateTime(milestone.plannedDate, 'yyyy-MM-dd') !==
              formatDateTime(milestone.originalDate, 'yyyy-MM-dd');
          return (
            <li
              key={milestone.label}
              aria-current={isNext ? 'step' : undefined}
              className={cn(ROW, 'px-4 py-3 text-sm', isNext && 'border-l-4 border-l-primary bg-primary-subtle pl-3')}
            >
              <div className="flex min-w-0 items-center gap-3">
                <MilestoneMarker status={milestone.status} />
                <span className="min-w-0 font-medium">
                  {milestone.label}
                  {isNext && (
                    <span className="ml-2 whitespace-nowrap text-xs font-semibold text-primary-text">
                      Prochain jalon
                    </span>
                  )}
                </span>
                {/* On a phone the status sits on the label's line */}
                <StatusBadge tone={status.tone} className="ml-auto md:hidden">
                  {status.text}
                </StatusBadge>
              </div>
              <div className="pl-8 md:pl-0">
                <span className="text-muted-foreground md:sr-only">Prévu : </span>
                {milestone.plannedDate ? (
                  <>
                    <span className="tabular-nums">{formatDateTime(milestone.plannedDate, DATE)}</span>
                    {shifted && milestone.originalDate && (
                      <span className="block text-xs text-muted-foreground">
                        Initialement le {formatDateTime(milestone.originalDate, DATE)}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </div>
              <div className="pl-8 md:pl-0">
                <span className="text-muted-foreground md:sr-only">Réel : </span>
                {milestone.actualDate ? (
                  <span className="tabular-nums">{formatDateTime(milestone.actualDate, DATE)}</span>
                ) : (
                  <span className="text-muted-foreground">
                    {milestone.status === 'not_required' ? '—' : 'Pas encore'}
                  </span>
                )}
              </div>
              <div className="hidden justify-end md:flex">
                <StatusBadge tone={status.tone}>{status.text}</StatusBadge>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The figures that answer "are we on schedule?" before reading any row */
function ScheduleSummary({ milestones }: { milestones: ScheduleMilestone[] }) {
  const required = milestones.filter(m => m.status !== 'not_required');
  const reached = required.filter(m => m.actualDate).length;
  const overdue = required.filter(m => m.status === 'overdue').length;
  const late = required.filter(m => m.status === 'done_late').length;
  const next = required
    .filter(m => !m.actualDate && m.plannedDate)
    .sort((a, b) => a.plannedDate!.getTime() - b.plannedDate!.getTime())[0];

  const tile = 'rounded-md border bg-card p-3';
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className={tile}>
        <dt className="text-xs text-muted-foreground">Jalons atteints</dt>
        <dd className="mt-1 text-lg font-semibold tabular-nums">
          {reached} <span className="text-sm font-normal text-muted-foreground">sur {required.length}</span>
        </dd>
      </div>
      <div className={cn(tile, overdue > 0 && 'border-destructive-border bg-destructive-subtle')}>
        <dt className="text-xs text-muted-foreground">Jalons en retard sur le planning</dt>
        <dd className={cn('mt-1 text-lg font-semibold tabular-nums', overdue > 0 && 'text-destructive')}>
          {overdue}
          {late > 0 && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              + {late} atteint{late > 1 ? 's' : ''} en retard
            </span>
          )}
        </dd>
      </div>
      <div className={cn(tile, 'col-span-2 sm:col-span-1')}>
        <dt className="text-xs text-muted-foreground">Prochain jalon</dt>
        <dd className="mt-1 text-sm">
          {next ? (
            <>
              <span className="font-semibold">{next.label}</span>
              <span className="block text-muted-foreground">
                {formatDateTime(next.plannedDate!, DATE)} · {statusOf(next).text.toLowerCase()}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">Tous les jalons prévus sont atteints</span>
          )}
        </dd>
      </div>
    </dl>
  );
}

export function ProvisionalTimeline({ project }: ProvisionalTimelineProps) {
  const schedule = useMemo(() => buildProjectSchedule(project), [project]);
  const { launchDate, fromCeValidation, ao, markets } = schedule;

  if (!ao) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Échéancier prévisionnel et réel</CardTitle>
          <CardDescription>
            Dates clés prévues de l’appel d’offres et des marchés, comparées aux dates réelles.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="Aucune date de lancement prévue"
            description="L’échéancier se calcule à partir de la date de lancement : renseignez-la dans le dossier."
            icon={CalendarClock}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <CardTitle>Échéancier prévisionnel et réel</CardTitle>
          <CardDescription>
            Dates prévues selon les délais réglementaires, comparées aux dates enregistrées. Un jalon atteint en avance
            ou en retard décale les suivants.
          </CardDescription>
        </div>
        <p className="shrink-0 rounded-md border bg-muted-subtle px-3 py-2 text-sm sm:text-right">
          <span className="block text-xs text-muted-foreground">
            {fromCeValidation ? 'Point de départ : validation CE' : 'Point de départ : lancement prévu'}
          </span>
          <span className="font-medium">{launchDate ? formatDateTime(launchDate, DATE) : '—'}</span>
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        <ScheduleSummary milestones={allMilestones(schedule)} />

        <section aria-labelledby="schedule-ao" className="space-y-3">
          <h3 id="schedule-ao" className="text-base font-semibold">
            Appel d’offres
          </h3>
          <MilestoneList milestones={ao} label="Jalons de l’appel d’offres" />
        </section>

        {markets.length > 0 ? (
          markets.map(({ market, label, milestones }) => {
            const holders = Array.from(
              new Set(
                (market.lots ?? [])
                  .map(lot => lot.bids?.find(bid => bid.id === lot.awardedBidId)?.companyName)
                  .filter(Boolean)
              )
            ).join(', ');
            const headingId = `schedule-market-${market.id ?? label}`;
            return (
              <section key={market.id ?? label} aria-labelledby={headingId} className="space-y-3">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 id={headingId} className="flex items-center gap-2 text-base font-semibold">
                    <Package className="h-4 w-4 text-primary" aria-hidden="true" />
                    Marché {label}
                  </h3>
                  {holders && <span className="text-sm text-muted-foreground">{holders}</span>}
                </div>
                <MilestoneList milestones={milestones} label={`Jalons du marché ${label}`} />
              </section>
            );
          })
        ) : (
          <EmptyState
            compact
            title="Pas encore de marché"
            description="Les jalons de chaque marché (approbation, visa, notification…) s’afficheront après l’attribution des lots."
            icon={Package}
          />
        )}
      </CardContent>
    </Card>
  );
}
