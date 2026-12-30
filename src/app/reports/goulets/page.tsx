'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { format, subMonths } from 'date-fns';
import { CalendarClock, Hourglass, OctagonAlert } from 'lucide-react';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, EMPTY_CELL } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { StageBadge, StatusBadge } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow, Reference } from '@/components/shared/dao-table-cells';
import { ROW_CHEVRON_COLUMN, ROW_CONTROL, ROW_LINK, ROW_LINK_TEXT, ROW_TARGET, RowChevron, RowChevronCell, RowChevronHead } from '@/components/shared/row-link';
import { ANY, useUrlFilters } from '@/hooks/use-url-filters';
import { useUrlParam } from '@/hooks/use-url-param';
import { cn } from '@/lib/utils';
import { LoadError } from '@/components/shared/load-error';
import { MetricCard } from '@/components/shared/metric-card';
import { TransitionLink } from '@/components/shared/transition-link';
import { getBottlenecks } from '@/lib/data';
import { formatDay, LEVEL_LABELS, workingDaysText, type BottleneckReport } from '@/lib/follow-up';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { getRoleLabel } from '@/lib/role-labels';
import type { ProjectStage, UserRole } from '@/lib/types';
import { PAGE_STACK } from '@/lib/page-frames';
import { BottlenecksPageSkeleton } from '@/components/ui/loading-skeletons';

/**
 * « Délais et goulets » (business-alignment plan, phase 6): where the dossiers wait now, and where the time went over a
 * period — from the recorded stage moves (SIGAO-API BottleneckService), never estimated. Every figure links to the
 * dossiers behind it (the /daos filters). Durations are working days; a median or 90th percentile needs at least
 * `minSample` stays, and every figure says how many it rests on.
 */

const BUCKETS = ['0 à 4 j.', '5 à 9 j.', '10 à 19 j.', '20 j. et plus'];
const KIND_LABELS = { service: 'ONSSA', outside: 'hors ONSSA', legal: 'délai légal', mixed: 'plusieurs' } as const;

const daos = (params: Record<string, string>) => `/daos?${new URLSearchParams(params).toString()}`;
const stageName = (stage: string) => STAGE_DISPLAY_NAMES[stage as ProjectStage] ?? stage;
const days = (n: number | null | undefined) => (n == null ? EMPTY_CELL : `${n.toLocaleString('fr-FR')} j.`);

/**
 * FunctionalAdmin reads the report without the DAO list or the dossiers (they give accesses and set the thresholds,
 * they don't work the dossiers): for them the figures and titles stay plain text instead of links they cannot open.
 */
function useOpensDossiers() {
  return useAuthStore(state => state.user?.role) !== 'FunctionalAdmin';
}

/** A link to a dossier, or its plain text for a role that cannot open it. */
function DossierLink({
  href,
  className,
  title,
  children,
}: {
  href: string;
  className: string;
  title?: string;
  children: ReactNode;
}) {
  if (!useOpensDossiers())
    return (
      <span className={className.replace('hover:underline', '')} title={title}>
        {children}
      </span>
    );
  return (
    <TransitionLink href={href} className={className} title={title}>
      {children}
    </TransitionLink>
  );
}

/** A count that opens the dossiers it counts; a zero, or a count for a role without the DAO list, stays plain text. */
function CountLink({ count, href, label }: { count: number; href: string; label: string }) {
  const opens = useOpensDossiers();
  if (count === 0) return <span className="text-muted-foreground">0</span>;
  if (!opens) return <span className="font-medium tabular-nums">{count}</span>;
  return (
    <TransitionLink
      href={href}
      className="font-medium text-primary-text underline-offset-4 hover:underline"
      aria-label={label}
    >
      {count}
    </TransitionLink>
  );
}

/** Where a stage's row leads: its dossiers in progress (nowhere for a role without the DAO list, or with none) */
const stageHref = (r: DurationRow, opens: boolean) =>
  opens && r.stage && r.current ? daos({ etape: r.stage, tri: 'arrivee' }) : null;

/** A cell that leaves the row's chevron column in place when this row opens nothing */
const EmptyChevronCell = () => <TableCell className={ROW_CHEVRON_COLUMN} />;

/** The period and the grouping in the URL: a shared link shows the same analysis */
const PERIOD_PARAMS = { from: 'du', to: 'au' } as const;
// typed date by date: applied after a pause
const PERIOD_TEXT = ['from', 'to'] as const;
const GROUPINGS: readonly ('etape' | 'detenteur')[] = ['etape', 'detenteur'];
const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

interface DurationRow {
  key: string;
  name: string;
  holder: string;
  holderKind: 'service' | 'outside' | 'mixed';
  current?: number;
  currentAccumulatedDays?: number;
  stage?: string;
  completed: number;
  median?: number | null;
  p90?: number | null;
  max?: number | null;
  share?: number | null;
  reconstructed: number;
  values: number[];
}

/**
 * Every stay as a square on one shared scale (the longest stay of the table), the median as a bar and the 90th
 * percentile as an outlined square: where most stays fall and how far the long ones go, at a glance. Decorative: the same values
 * are in the row's cells.
 */
function DotStrip({
  values,
  median,
  p90,
  scaleMax,
}: {
  values: number[];
  median?: number | null;
  p90?: number | null;
  scaleMax: number;
}) {
  if (values.length === 0) return <span className="text-muted-foreground">{EMPTY_CELL}</span>;
  const x = (v: number) => 6 + (v / Math.max(scaleMax, 1)) * 148;
  return (
    <svg viewBox="0 0 160 24" className="h-6 w-40" aria-hidden="true" focusable="false">
      <line x1="6" x2="154" y1="12" y2="12" className="stroke-border" strokeWidth="1" />
      {values.map((v, i) => (
        <rect key={i} x={x(v) - 3} y={9} width={6} height={6} className="fill-primary" fillOpacity={0.45} />
      ))}
      {median != null && (
        <line x1={x(median)} x2={x(median)} y1="4" y2="20" className="stroke-foreground" strokeWidth="2" />
      )}
      {p90 != null && <rect x={x(p90) - 5} y={7} width={10} height={10} className="fill-none stroke-destructive" strokeWidth="1.5" />}
    </svg>
  );
}

/** The sample behind a figure, said every time; « trop peu » when no percentile is drawn from it. */
function SampleCell({ n, reconstructed, minSample }: { n: number; reconstructed: number; minSample: number }) {
  return (
    <span className="tabular-nums">
      {n}
      {n > 0 && n < minSample && (
        <StatusBadge tone="neutral" icon={null} className="ml-2 text-xs">
          trop peu
        </StatusBadge>
      )}
      {reconstructed > 0 && (
        <span className="block text-xs text-muted-foreground">
          dont {reconstructed} reconstitué{reconstructed > 1 ? 's' : ''}
        </span>
      )}
    </span>
  );
}

const pct = (n: number | null | undefined, completed: number, minSample: number) =>
  n != null ? days(n) : completed > 0 && completed < minSample ? `n < ${minSample}` : EMPTY_CELL;

function DurationTable({
  rows,
  minSample,
  first,
  holderLabel = 'Détenteur',
  current = false,
}: {
  rows: DurationRow[];
  minSample: number;
  first: string;
  holderLabel?: string;
  current?: boolean;
}) {
  const opens = useOpensDossiers();
  const scaleMax = Math.max(1, ...rows.map(r => r.max ?? 0));
  const anyOpens = rows.some(r => stageHref(r, opens));
  return (
    <>
      {/* phones: one card per row */}
      <ul className="divide-y rounded-md border md:hidden">
        {rows.map(r => {
          const href = stageHref(r, opens);
          return (
          <li key={r.key} className={cn('space-y-2 p-3 text-sm', href && ROW_TARGET)}>
            {href ? (
              <div className="flex items-start justify-between gap-2">
                <TransitionLink href={href} className={ROW_LINK}>
                  <span className={ROW_LINK_TEXT}>{r.name}</span>
                </TransitionLink>
                <RowChevron className="mt-1" />
              </div>
            ) : (
              <p className="font-medium">{r.name}</p>
            )}
            <p className="text-xs text-muted-foreground">
              {r.holder} · {KIND_LABELS[r.holderKind]}
            </p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
              {current && r.current != null && r.stage && (
                <>
                  <dt className="text-muted-foreground">En cours</dt>
                  <dd className={cn(href && ROW_CONTROL, 'w-fit')}>
                    <CountLink
                      count={r.current}
                      href={daos({ etape: r.stage, tri: 'arrivee' })}
                      label={`${r.current} dossiers à l’étape ${r.name}`}
                    />
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">Séjours terminés</dt>
              <dd>
                <SampleCell n={r.completed} reconstructed={r.reconstructed} minSample={minSample} />
              </dd>
              <dt className="text-muted-foreground">Médiane</dt>
              <dd className="tabular-nums">{pct(r.median, r.completed, minSample)}</dd>
              <dt className="text-muted-foreground">90e centile</dt>
              <dd className="tabular-nums">{pct(r.p90, r.completed, minSample)}</dd>
              <dt className="text-muted-foreground">Maximum</dt>
              <dd className="tabular-nums">{days(r.max)}</dd>
              <dt className="text-muted-foreground">Part du temps</dt>
              <dd className="tabular-nums">{r.share == null ? EMPTY_CELL : `${r.share.toLocaleString('fr-FR')} %`}</dd>
            </dl>
            <DotStrip values={r.values} median={r.median} p90={r.p90} scaleMax={scaleMax} />
          </li>
          );
        })}
      </ul>
      <div className="hidden md:block">
        <Table containerClassName="rounded-md border" scrollLabel={`Temps de traitement, ${first.toLowerCase()}`}>
          <TableHeader>
            <TableRow>
              <TableHead>{first}</TableHead>
              <TableHead className="hidden xl:table-cell">{holderLabel}</TableHead>
              {current && <TableHead numeric>En cours</TableHead>}
              <TableHead numeric>Séjours terminés</TableHead>
              <TableHead numeric>Médiane</TableHead>
              <TableHead numeric>90e centile</TableHead>
              <TableHead numeric className="hidden lg:table-cell">
                Maximum
              </TableHead>
              <TableHead>
                Répartition<span className="sr-only"> (graphique, valeurs dans les autres colonnes)</span>
              </TableHead>
              <TableHead numeric>Part du temps</TableHead>
              {anyOpens && <RowChevronHead />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(r => (
              <LinkRow key={r.key} href={stageHref(r, opens)}>
                <TableCell className="font-medium">
                  {r.name}
                  <span className="block text-xs font-normal text-muted-foreground xl:hidden">{r.holder}</span>
                </TableCell>
                <TableCell className="hidden text-sm xl:table-cell">
                  {r.holder}
                  <span className="block text-xs text-muted-foreground">{KIND_LABELS[r.holderKind]}</span>
                </TableCell>
                {current && (
                  <TableCell numeric>
                    {r.stage && r.current != null ? (
                      <CountLink
                        count={r.current}
                        href={daos({ etape: r.stage, tri: 'arrivee' })}
                        label={`${r.current} dossiers à l’étape ${r.name}`}
                      />
                    ) : (
                      EMPTY_CELL
                    )}
                  </TableCell>
                )}
                <TableCell numeric>
                  <SampleCell n={r.completed} reconstructed={r.reconstructed} minSample={minSample} />
                </TableCell>
                <TableCell numeric className="tabular-nums">
                  {pct(r.median, r.completed, minSample)}
                </TableCell>
                <TableCell numeric className="tabular-nums">
                  {pct(r.p90, r.completed, minSample)}
                </TableCell>
                <TableCell numeric className="hidden tabular-nums lg:table-cell">
                  {days(r.max)}
                </TableCell>
                <TableCell>
                  <DotStrip values={r.values} median={r.median} p90={r.p90} scaleMax={scaleMax} />
                </TableCell>
                <TableCell numeric className="tabular-nums">
                  {r.share == null ? EMPTY_CELL : `${r.share.toLocaleString('fr-FR')} %`}
                </TableCell>
                {anyOpens && (stageHref(r, opens) ? <RowChevronCell /> : <EmptyChevronCell />)}
              </LinkRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <svg viewBox="0 0 10 10" className="h-2.5 w-2.5" aria-hidden="true">
            <rect x="1" y="1" width="8" height="8" className="fill-primary" fillOpacity={0.45} />
          </svg>
          un séjour
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-3 border-l-2 border-foreground" aria-hidden="true" /> médiane
        </span>
        <span className="inline-flex items-center gap-2">
          <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
            <rect x="1.5" y="1.5" width="9" height="9" className="fill-none stroke-destructive" strokeWidth="1.5" />
          </svg>
          90e centile
        </span>
        <span>Échelle commune : de 0 à {scaleMax} j. ouvrés.</span>
      </p>
    </>
  );
}

function BottlenecksPage() {
  const today = new Date();
  const opens = useOpensDossiers();
  const {
    values: period,
    applied,
    setFilter,
  } = useUrlFilters({ params: PERIOD_PARAMS, text: PERIOD_TEXT, local: true });
  // the last twelve months unless the URL gives another period
  const defaults = { from: format(subMonths(today, 12), 'yyyy-MM-dd'), to: format(today, 'yyyy-MM-dd') };
  const from = isDay(applied.from) ? applied.from : defaults.from;
  const to = isDay(applied.to) ? applied.to : defaults.to;
  const [report, setReport] = useState<BottleneckReport | null>(null);
  // Each request is keyed by its period and attempt: only the latest one updates the view, and another
  // period is not in error until it fails too.
  const [attempt, setAttempt] = useState(0);
  const [groupBy, setGroupBy] = useUrlParam('regroupement', 'etape', { allowed: GROUPINGS });
  const request = `${from}|${to}|${attempt}`;
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [settledFor, setSettledFor] = useState<string | null>(null);
  const failed = failedFor === request;
  const loading = settledFor !== request;
  useEffect(() => {
    let current = true;
    getBottlenecks(from, to).then(
      data => {
        if (!current) return;
        setReport(data);
        setSettledFor(request);
      },
      () => {
        if (!current) return;
        setFailedFor(request);
        setSettledFor(request);
      }
    );
    return () => {
      current = false;
    };
  }, [from, to, request]);

  const header = (
    <PageHeader
        title="Délais et goulets"
        description="Attentes en cours et temps de traitement des dossiers, en jours ouvrés."
      />
  );

  if (failed && !report)
    return (
      <div className={PAGE_STACK}>
        {header}
        <LoadError title="Le rapport n’a pas pu être chargé" onRetry={() => setAttempt(n => n + 1)} />
      </div>
    );
  if (!report) return <BottlenecksPageSkeleton />;

  // the totals of the first table's columns
  const blocked = report.backlog.reduce((sum, row) => sum + row.critical, 0);
  const longWaits = report.backlog.reduce((sum, row) => sum + row.warning, 0);
  const waitedDays = report.backlog.reduce((sum, row) => sum + (row.kind === 'legal' ? 0 : row.accumulatedDays), 0);

  return (
    <div className={PAGE_STACK}>
      {header}

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title="Dossiers bloqués"
          value={blocked}
          icon={OctagonAlert}
          alert={blocked > 0}
          prominent
          description={`sur ${report.dossiers} dossier${report.dossiers > 1 ? 's' : ''} dans le circuit`}
        />
        <MetricCard
          title="Attente longue"
          value={longWaits}
          icon={Hourglass}
          description="Dossiers au-delà du premier seuil de leur étape"
        />
        <MetricCard
          title="Jours d’attente cumulés"
          value={waitedDays.toLocaleString('fr-FR')}
          icon={CalendarClock}
          description="Jours ouvrés, délai légal exclu"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Où attendent les dossiers maintenant</CardTitle>
          <CardDescription>
            {report.dossiers} dossier{report.dossiers > 1 ? 's' : ''} dans le circuit, groupés par qui les détient. Les
            jours cumulés additionnent les attentes en cours ; le délai légal de remise des offres n’y est pas compté.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {report.backlog.length === 0 ? (
            <EmptyState compact title="Aucun dossier en attente" />
          ) : (
            <Table containerClassName="rounded-md border" scrollLabel="Attentes en cours par détenteur">
              <TableHeader>
                <TableRow>
                  <TableHead>Chez</TableHead>
                  <TableHead numeric>Dossiers</TableHead>
                  {BUCKETS.map(b => (
                    <TableHead key={b} numeric className="hidden whitespace-nowrap lg:table-cell">
                      {b}
                    </TableHead>
                  ))}
                  <TableHead numeric>Attente longue</TableHead>
                  <TableHead numeric>Bloqués</TableHead>
                  <TableHead numeric>Jours cumulés</TableHead>
                  <TableHead>Le plus ancien</TableHead>
                  {opens && <RowChevronHead />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.backlog.map(row => (
                  <LinkRow key={row.party} href={opens && row.dossiers > 0 ? daos({ chez: row.party }) : null}>
                    <TableCell>
                      <span className="font-medium">{row.label}</span>
                      <span className="block text-xs text-muted-foreground">{KIND_LABELS[row.kind]}</span>
                    </TableCell>
                    <TableCell numeric>
                      <CountLink
                        count={row.dossiers}
                        href={daos({ chez: row.party })}
                        label={`${row.dossiers} dossiers chez ${row.label}`}
                      />
                    </TableCell>
                    {row.buckets.map((n, i) => (
                      <TableCell key={i} numeric className="hidden tabular-nums lg:table-cell">
                        {n}
                      </TableCell>
                    ))}
                    <TableCell numeric>
                      <CountLink
                        count={row.warning}
                        href={daos({ chez: row.party, delai: 'warning' })}
                        label={`${row.warning} dossiers en attente longue chez ${row.label}`}
                      />
                    </TableCell>
                    <TableCell numeric>
                      <CountLink
                        count={row.critical}
                        href={daos({ chez: row.party, delai: 'critical' })}
                        label={`${row.critical} dossiers bloqués chez ${row.label}`}
                      />
                    </TableCell>
                    <TableCell numeric className="tabular-nums">
                      {row.kind === 'legal' ? EMPTY_CELL : row.accumulatedDays.toLocaleString('fr-FR')}
                    </TableCell>
                    <TableCell>
                      {row.oldest ? (
                        <DossierLink
                          href={`/dao/${row.oldest.projectId}`}
                          className="line-clamp-2 max-w-xs text-sm hover:underline"
                          title={row.oldest.title}
                        >
                          {row.oldest.reference ? (
<span className="font-mono">{row.oldest.reference}</span>
) : (
row.oldest.title
)}
                          <span className="text-muted-foreground"> · {workingDaysText(row.oldest.workingDays)}</span>
                        </DossierLink>
                      ) : (
                        EMPTY_CELL
                      )}
                    </TableCell>
                    {opens && (row.dossiers > 0 ? <RowChevronCell /> : <EmptyChevronCell />)}
                  </LinkRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Les dossiers qui attendent depuis le plus longtemps</CardTitle>
          <CardDescription>Les dix plus longues attentes en cours, délai légal exclu.</CardDescription>
        </CardHeader>
        <CardContent>
          {report.oldest.length === 0 ? (
            <EmptyState compact title="Aucun dossier en attente" />
          ) : (
            <Table containerClassName="rounded-md border" scrollLabel="Les plus longues attentes">
              <TableHeader>
                <TableRow>
                  <TableHead>Dossier</TableHead>
                  <TableHead>Étape</TableHead>
                  <TableHead>Chez</TableHead>
                  <TableHead>Depuis</TableHead>
                  <TableHead>Délai</TableHead>
                  {opens && <RowChevronHead />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.oldest.map(o => (
                  <LinkRow key={o.dossier.projectId} href={opens ? `/dao/${o.dossier.projectId}` : null}>
                    <TableCell className="min-w-48 max-w-md">
                      <DossierLink
                        href={`/dao/${o.dossier.projectId}`}
                        className="line-clamp-2 font-medium hover:underline"
                      >
                        {o.dossier.title}
                      </DossierLink>
                      {o.dossier.reference && (
                        <Reference value={o.dossier.reference} className="text-xs text-muted-foreground" />
                      )}
                    </TableCell>
                    <TableCell>
                      <StageBadge stage={o.stage as ProjectStage} />
                    </TableCell>
                    <TableCell>{o.holderLabel}</TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {formatDay(o.since)} · {workingDaysText(o.dossier.workingDays)}
                    </TableCell>
                    <TableCell>
                      {o.level === 'normal' ? (
                        <span className="text-muted-foreground">{LEVEL_LABELS.normal}</span>
                      ) : (
                        <StatusBadge tone={o.level === 'critical' ? 'danger' : 'warning'} icon={null}>
                          {LEVEL_LABELS[o.level]}
                        </StatusBadge>
                      )}
                    </TableCell>
                    {opens && <RowChevronCell />}
                  </LinkRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="period-title" className="space-y-3 border-t pt-6">
        <h2 id="period-title" className="text-xl font-semibold">
          Analyse sur la période
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1">
            <Label htmlFor="period-from">Du</Label>
            <Input
              id="period-from"
              type="date"
              value={period.from || defaults.from}
              max={to}
              onChange={e => e.target.value && setFilter('from', e.target.value)}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="period-to">Au</Label>
            <Input
              id="period-to"
              type="date"
              value={period.to || defaults.to}
              min={from}
              onChange={e => e.target.value && setFilter('to', e.target.value)}
            />
          </div>
        </div>
        {failed && (
          <LoadError title="La période demandée n’a pas pu être chargée" onRetry={() => setAttempt(n => n + 1)} />
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {loading ? 'Mise à jour… ' : ''}Données affichées du {formatDay(report.from)} au {formatDay(report.to)}.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Temps de traitement</CardTitle>
          <CardDescription>Durée des passages terminés sur la période, en jours ouvrés.</CardDescription>
          <div role="group" aria-label="Regrouper les durées" className="no-print flex flex-wrap gap-2 pt-2">
            <Button
              size="sm"
              variant={groupBy === 'etape' ? 'secondary' : 'outline'}
              aria-pressed={groupBy === 'etape'}
              onClick={() => setGroupBy('etape')}
            >
              Par étape
            </Button>
            <Button
              size="sm"
              variant={groupBy === 'detenteur' ? 'secondary' : 'outline'}
              aria-pressed={groupBy === 'detenteur'}
              onClick={() => setGroupBy('detenteur')}
            >
              Par détenteur
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {report.reconstructedVisits > 0 && (
            <p className="text-sm text-muted-foreground">
              Dates reconstituées à partir de l’historique pour {report.reconstructedVisits} des {report.visits} séjours
              terminés. Ces dates peuvent être moins précises.
            </p>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer font-medium text-primary-text">Comment lire les durées</summary>
            <div className="mt-2 space-y-2 text-muted-foreground">
              <p>
                Un séjour commence à l’arrivée à une étape. Sa date de fin détermine la période où il est compté. Les
                samedis, dimanches et jours fériés sont exclus.
              </p>
              <p>
                La moitié des séjours durent au plus la médiane. Neuf sur dix durent au plus le 90e centile (rang le
                plus proche). Ces valeurs sont calculées à partir de {report.minSample} séjours.
              </p>
              <p>
                Le regroupement par détenteur réunit ses étapes. L’appel à concurrence inclut le délai légal et le
                traitement par le service des marchés.
              </p>
            </div>
          </details>
          <div className={groupBy === 'etape' ? undefined : 'hidden print:block'}>
            <h3 className="sr-only print:not-sr-only">Temps passé par étape</h3>
            <DurationTable
              rows={report.stageDurations.map(s => ({ ...s, key: s.stage, name: stageName(s.stage) }))}
              minSample={report.minSample}
              first="Étape"
              current
            />
          </div>
          <div className={groupBy === 'detenteur' ? undefined : 'hidden print:block'}>
            <h3 className="sr-only print:not-sr-only">Temps passé par détenteur</h3>
            <DurationTable
              rows={report.holderDurations.map(h => ({
                ...h,
                key: h.holder,
                name: h.holder,
                holder: h.stages.map(stageName).join(', '),
              }))}
              minSample={report.minSample}
              first="Détenteur"
              holderLabel="Étapes"
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Retours pour corrections</CardTitle>
            <CardDescription>
              Sur la période, à quelle étape et par qui.{' '}
              <CountLink
                count={report.reworkedDossiers}
                href={daos({ situation: 'rework' })}
                label={`${report.reworkedDossiers} dossiers retournés au moins deux fois`}
              />{' '}
              dossier{report.reworkedDossiers > 1 ? 's' : ''} retourné{report.reworkedDossiers > 1 ? 's' : ''} au moins
              deux fois depuis leur création.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {report.returns.length === 0 ? (
              <EmptyState compact title="Aucun retour sur la période" />
            ) : (
              <Table containerClassName="rounded-md border" scrollLabel="Retours pour corrections">
                <TableHeader>
                  <TableRow>
                    <TableHead>Depuis l’étape</TableHead>
                    <TableHead>Renvoyé vers</TableHead>
                    <TableHead>Par</TableHead>
                    <TableHead numeric>Retours</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.returns.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell>{stageName(r.fromStage)}</TableCell>
                      <TableCell>{stageName(r.toStage)}</TableCell>
                      <TableCell className="text-sm">
                        {r.reviewer ?? EMPTY_CELL}
                        {/* the account name often already says its service */}
                        {r.reviewerRole && !r.reviewer?.includes('(') && (
                          <span className="text-muted-foreground"> ({getRoleLabel(r.reviewerRole as UserRole)})</span>
                        )}
                      </TableCell>
                      <TableCell numeric className="tabular-nums">
                        {r.count}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Durée de bout en bout</CardTitle>
            <CardDescription>
              De la création du dossier à son arrivée en contractualisation, par mois d’arrivée. Médiane calculée à
              partir de {report.minSample} dossiers.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {report.trend.length === 0 ? (
              <EmptyState compact title="Aucun dossier arrivé en contractualisation sur la période" />
            ) : (
              <Table containerClassName="rounded-md border" scrollLabel="Durée de bout en bout par mois">
                <TableHeader>
                  <TableRow>
                    <TableHead>Mois</TableHead>
                    <TableHead numeric>Dossiers</TableHead>
                    <TableHead numeric>Médiane</TableHead>
                    <TableHead numeric>Maximum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.trend.map(m => (
                    <TableRow key={m.month}>
                      <TableCell className="tabular-nums">{`${m.month.slice(5, 7)}/${m.month.slice(0, 4)}`}</TableCell>
                      <TableCell numeric className="tabular-nums">
                        {m.count}
                      </TableCell>
                      <TableCell numeric className="tabular-nums">
                        {days(m.median)}
                      </TableCell>
                      <TableCell numeric className="tabular-nums">
                        {days(m.max)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default withAuth(BottlenecksPage, ['Admin', 'Consultant', 'FunctionalAdmin']);
