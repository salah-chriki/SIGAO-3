'use client';

import { ArrowRight, RotateCcw } from 'lucide-react';
import { TransitionLink } from '@/components/shared/transition-link';
import { cn } from '@/lib/utils';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import type { ProjectStage } from '@/lib/types';
import {
  type HoldLevel,
  type Journey,
  type JourneyStep,
  type WorkCalendar,
  HOLDER_LANES,
  LEVEL_LABELS,
  STAGE_HOLDERS,
  formatDay,
  stayLevel,
  workingDaysText,
} from '@/lib/follow-up';

/**
 * The « Parcours du dossier » as a swimlane: one lane per holder (the service, the outside body or the legal window
 * that held the dossier), one bar per stay, on a calendar axis. A bar's colour compares the stay with its stage's
 * thresholds (/admin/calendrier): in time, « attente longue », « bloqué »; the bid window is legal time, grey.
 * Returns for corrections carry an arrow; rebuilt stays are striped.
 *
 * The chart is a picture (role="img") with a summary; every value it draws is in the table under it, which is the
 * accessible way through. Above it, the time per holder answers « who held it, for how long » in words.
 */

const DAY = 86_400_000;
const dayNumber = (value: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : Math.floor(new Date(value).getTime() / DAY);
};
const dayLabel = (n: number) => {
  const d = new Date(n * DAY);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

type Level = HoldLevel | 'legal';

const BAR_STYLES: Record<Level, string> = {
  normal: 'border-success-border bg-success-subtle text-success',
  warning: 'border-warning-border bg-warning-subtle text-warning-text',
  critical: 'border-destructive-border bg-destructive-subtle text-destructive',
  legal: 'border-border bg-muted text-muted-foreground',
};
const LEGEND: { level: Level; label: string }[] = [
  { level: 'normal', label: LEVEL_LABELS.normal },
  { level: 'warning', label: LEVEL_LABELS.warning },
  { level: 'critical', label: LEVEL_LABELS.critical },
  { level: 'legal', label: 'Délai légal (appel à concurrence)' },
];

interface Stay {
  step: JourneyStep;
  lane: string;
  start: number;
  end: number;
  level: Level;
}

function staysOf(journey: Journey, thresholds: WorkCalendar['thresholds'] | undefined, today: number): Stay[] {
  return journey.steps
    .filter(step => step.toStage !== 'CLOSED' && STAGE_HOLDERS[step.toStage])
    .map(step => ({
      step,
      lane: STAGE_HOLDERS[step.toStage].lane,
      start: dayNumber(step.at),
      end: step.leftAt ? dayNumber(step.leftAt) : today,
      level: stayLevel(step.toStage, step.workingDays, thresholds),
    }));
}

/** Working days per holder over the whole journey, the biggest first. */
export function timeByHolder(journey: Journey) {
  const totals = new Map<string, number>();
  for (const step of journey.steps) {
    const holder = STAGE_HOLDERS[step.toStage];
    if (!holder) continue;
    totals.set(holder.lane, (totals.get(holder.lane) ?? 0) + step.workingDays);
  }
  const all = [...totals.values()].reduce((a, b) => a + b, 0);
  return [...totals.entries()]
    .map(([lane, days]) => ({ lane, days, share: all > 0 ? Math.round((100 * days) / all) : 0 }))
    .sort((a, b) => b.days - a.days);
}

function ticksFor(min: number, max: number): number[] {
  const span = max - min;
  const ticks: number[] = [min];
  if (span <= 45) {
    // weekly: each Monday
    for (let d = min; d <= max; d++) if (new Date(d * DAY).getUTCDay() === 1) ticks.push(d);
  } else {
    for (let d = min; d <= max; d++) if (new Date(d * DAY).getUTCDate() === 1) ticks.push(d);
  }
  if (max > min) ticks.push(max);
  // no label closer than 6 % of the axis to the one before it (the last day always shows)
  return [...new Set(ticks)].filter((t, i, all) => i === 0 || t === max || (t - all[i - 1]) / Math.max(span, 1) > 0.06);
}

export function HolderTotals({ journey }: { journey: Journey }) {
  const rows = timeByHolder(journey);
  if (rows.length === 0) return null;
  return (
    <ul className="space-y-2" aria-label="Temps passé chez chaque détenteur">
      {rows.map(row => (
        <li
          key={row.lane}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[14rem_minmax(0,1fr)_auto]"
        >
          <span className="min-w-0 break-words font-medium">{row.lane}</span>
          <span className="order-3 col-span-2 h-2 rounded-full bg-muted sm:order-none sm:col-span-1" aria-hidden="true">
            <span
              className="block h-2 rounded-full bg-primary"
              style={{ width: `${Math.max(row.share, row.days > 0 ? 2 : 0)}%` }}
            />
          </span>
          <span className="whitespace-nowrap tabular-nums text-muted-foreground">
            {row.days === 0 ? '< 1 j. ouvré' : workingDaysText(row.days)} · {row.share} %
          </span>
        </li>
      ))}
    </ul>
  );
}

export function JourneySwimlane({
  journey,
  thresholds,
  today = new Date().toISOString().slice(0, 10),
}: {
  journey: Journey;
  thresholds?: WorkCalendar['thresholds'];
  today?: string;
}) {
  const todayN = dayNumber(today);
  const stays = staysOf(journey, thresholds, todayN);
  if (stays.length === 0) return null;
  const min = Math.min(...stays.map(s => s.start));
  const max = Math.max(todayN, ...stays.map(s => s.end), min + 1);
  // a little room after the last day, so a stay that ends today is still visible
  const span = Math.max(max - min, 1) * 1.04;
  const x = (d: number) => ((d - min) / span) * 100;
  const lanes = HOLDER_LANES.filter(lane => stays.some(s => s.lane === lane));
  const late = stays.filter(s => s.level === 'warning' || s.level === 'critical').length;
  const summary =
    `Frise du parcours du ${formatDay(new Date(min * DAY).toISOString())} au ${formatDay(new Date(max * DAY).toISOString())} : ` +
    `${stays.length} séjour${stays.length > 1 ? 's' : ''} chez ${lanes.length} détenteur${lanes.length > 1 ? 's' : ''}, ` +
    `${late} au-delà des seuils de l’étape. Le détail de chaque séjour est dans le tableau qui suit.`;

  return (
    <figure className="space-y-3">
      <div
        className="overflow-x-auto rounded-md border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        // scrollable on phones: it must take the keyboard focus to be scrolled without a mouse
        tabIndex={0}
        role="region"
        aria-label="Frise du parcours, défilement horizontal"
      >
        <div role="img" aria-label={summary} className="min-w-swimlane">
          {/* axis */}
          <div className="grid grid-cols-[11rem_minmax(0,1fr)] border-b bg-muted text-xs text-muted-foreground">
            <div className="px-3 py-2 font-medium">Détenteur</div>
            <div className="relative h-8">
              {ticksFor(min, max).map(t => (
                <span key={t} className="absolute top-2 -translate-x-1/2 tabular-nums" style={{ left: `${x(t)}%` }}>
                  {dayLabel(t)}
                </span>
              ))}
            </div>
          </div>
          {lanes.map(lane => (
            <div key={lane} className="grid grid-cols-[11rem_minmax(0,1fr)] border-b last:border-b-0">
              <div className="px-3 py-2 text-sm font-medium leading-tight">{lane}</div>
              <div className="relative min-h-12">
                {ticksFor(min, max).map(t => (
                  <span
                    key={t}
                    className="absolute inset-y-0 border-l border-dashed border-border"
                    style={{ left: `${x(t)}%` }}
                  />
                ))}
                {stays
                  .filter(s => s.lane === lane)
                  .map(s => {
                    const width = Math.max(((s.end - s.start) / span) * 100, 0.8);
                    const stage = STAGE_DISPLAY_NAMES[s.step.toStage as ProjectStage] ?? s.step.toStage;
                    return (
                      <span
                        key={s.step.id}
                        title={`${stage} · ${formatDay(s.step.at)} → ${s.step.leftAt ? formatDay(s.step.leftAt) : 'en cours'} · ${workingDaysText(s.step.workingDays)}`}
                        className={cn(
                          'absolute top-2 flex h-8 items-center gap-1 overflow-hidden whitespace-nowrap rounded-sm border px-1 text-xs font-medium tabular-nums',
                          BAR_STYLES[s.level],
                          s.step.current && 'border-r-2 border-dashed',
                          s.step.reconstructed && 'bg-stripes'
                        )}
                        style={{ left: `${x(s.start)}%`, width: `${width}%` }}
                      >
                        {s.step.kind === 'return' && <RotateCcw className="h-3 w-3 shrink-0" />}
                        {width > 6 && <span>{s.step.workingDays === 0 ? '< 1 j.' : `${s.step.workingDays} j.`}</span>}
                      </span>
                    );
                  })}
                <span className="absolute inset-y-0 border-l-2 border-primary" style={{ left: `${x(todayN)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {LEGEND.map(item => (
          <span key={item.level} className="inline-flex items-center gap-2">
            <span className={cn('inline-block h-3 w-5 rounded-sm border', BAR_STYLES[item.level])} aria-hidden="true" />
            {item.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-2">
          <RotateCcw className="h-3 w-3" aria-hidden="true" /> Retour pour corrections
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="bg-stripes inline-block h-3 w-5 rounded-sm border bg-card" aria-hidden="true" />
          Reconstitué depuis l’historique
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-3 border-l-2 border-primary" aria-hidden="true" /> Aujourd’hui
        </span>
        <span>Durées en jours ouvrés ; couleur selon les seuils de l’étape.</span>
      </figcaption>
    </figure>
  );
}

/**
 * The parcours in the « Historique » tab: the time per holder and a link to the full page (/dao/[id]/parcours), which
 * has the swimlane and the table. The tab used to hold the whole table, cut to two columns on phones.
 */
export function JourneySummaryCard({ journey, projectId }: { journey: Journey; projectId: string }) {
  if (journey.steps.length === 0) return null;
  const f = journey.followUp;
  return (
    <section aria-labelledby="journey-summary-title" className="space-y-4 rounded-lg border bg-card p-4 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="journey-summary-title" className="text-lg font-semibold">
          Parcours du dossier
        </h3>
        <TransitionLink
          href={`/dao/${projectId}/parcours`}
          className="inline-flex min-h-6 items-center gap-1 text-sm font-medium text-primary-text underline-offset-4 hover:underline"
        >
          Voir le parcours complet
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </TransitionLink>
      </div>
      <p className="text-sm text-muted-foreground">
        {journey.steps.length} changement{journey.steps.length > 1 ? 's' : ''} d’étape
        {journey.returns > 0 && `, ${journey.returns} retour${journey.returns > 1 ? 's' : ''} pour corrections`}
        {f.totalWorkingDays != null &&
          ` · ${f.finished ? 'traité en' : 'en cours depuis'} ${workingDaysText(f.totalWorkingDays)}`}
        . Temps passé chez chaque détenteur :
      </p>
      <HolderTotals journey={journey} />
    </section>
  );
}
