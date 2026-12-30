'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ANY, useUrlFilters } from '@/hooks/use-url-filters';
import { RowChevron } from '@/components/shared/row-link';
import { ChevronLeft, ChevronRight, Search, UserCheck } from 'lucide-react';
import type { Project, ProjectStage } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { useDirectionStore } from '@/stores/direction-store';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { DashboardSectionSkeleton } from '@/components/ui/loading-skeletons';
import { TransitionLink } from '@/components/shared/transition-link';
import { LoadError } from '@/components/shared/load-error';
import { Reference } from '@/components/shared/dao-table-cells';
import { PROJECT_STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { lastActivity, rolesWaitedOn } from '@/lib/task-inbox';
import { CONTRACTED_LABEL, isContracted } from '@/lib/dao-follow-up';
import { type Hold, LEVEL_LABELS, LEVEL_RANK, holdDuration, thresholdText, workingDaysText } from '@/lib/follow-up';
import { getRoleLabel } from '@/lib/role-labels';
import { formatMAD } from '@/lib/format-amount';
import { differenceInCalendarDays } from 'date-fns';
import { cn } from '@/lib/utils';
import { matchesSearch, searchWords } from '@/lib/search-text';

/** The stages of the app's workflow, which ends at contractualisation. */
const COLUMNS: ProjectStage[] = [
  PROJECT_STAGES.ELABORATION,
  PROJECT_STAGES.EXAMEN_SM,
  PROJECT_STAGES.VALIDATION_CE,
  PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
  PROJECT_STAGES.READY_FOR_PUBLICATION,
  PROJECT_STAGES.TENDERING,
  PROJECT_STAGES.AWARDING,
  PROJECT_STAGES.CONTRACTING,
];

/** The board's filters in the URL: `q` and `direction` are the list view's too, so switching view keeps them */
const BOARD_PARAMS = { query: 'q', direction: 'direction', turn: 'attente' } as const;
const BOARD_TEXT = ['query'] as const;

/** Cards shown per column before "Afficher les N autres": the page scrolls, never a column inside it. */
const COLUMN_PAGE = 5;

interface BoardItem {
  project: Project;
  waitingOn: ReturnType<typeof rolesWaitedOn>;
  /** Calendar days since the latest event, only when the API's follow-up is missing */
  days?: number;
  /** The longest current wait, from the API's follow-up: its level is the list's and the dossier page's */
  hold?: Hold;
}

/** A compact card for the board: reference, title, who acts, since when. The full card is on the dossier page. */
function BoardCard({ item, directionAbbr }: { item: BoardItem; directionAbbr?: string }) {
  const { project, waitingOn, days, hold } = item;
  const forSm = waitingOn.includes('SM');
  const title = project.dao?.title || project.name || 'Sans titre';
  return (
    <TransitionLink
      href={`/dao/${project.id}${forSm ? '?tab=action' : ''}`}
      className={cn(
        'group block rounded-sm border bg-card p-3 text-sm transition-colors hover:border-primary-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        forSm && 'border-primary-border'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Reference value={project.dao?.reference} className="text-xs text-muted-foreground" />
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
          {directionAbbr}
          <RowChevron />
        </span>
      </div>
      <p className="mt-1 line-clamp-2 font-medium text-foreground" title={title}>
        {title}
      </p>
      <p className="mt-1 text-xs text-muted-foreground tabular-nums">{formatMAD(project.dao?.estimatedBudget ?? 0)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        {waitingOn.length > 0 && (
          <span
            className={cn(
              'inline-flex items-center gap-1',
              forSm ? 'font-semibold text-primary-text' : 'text-muted-foreground'
            )}
          >
            <UserCheck className="size-3" aria-hidden="true" />
            {forSm ? 'À vous' : waitingOn.map(getRoleLabel).join(', ')}
          </span>
        )}
        {isContracted(project) ? (
          <StatusBadge tone="success" className="text-xs">
            {CONTRACTED_LABEL}
          </StatusBadge>
        ) : hold ? (
          hold.level === 'normal' ? (
            <span className="text-muted-foreground">{holdDuration(hold)}</span>
          ) : (
            <StatusBadge
              tone={hold.level === 'critical' ? 'danger' : 'warning'}
              className="text-xs"
              title={thresholdText(hold)}
            >
              {LEVEL_LABELS[hold.level]} · {workingDaysText(hold.workingDays)}
            </StatusBadge>
          )
        ) : (
          days !== undefined && (
            <span className="text-muted-foreground">
              {days === 0 ? 'Aujourd’hui' : `${days} jour${days > 1 ? 's' : ''}`}
            </span>
          )
        )}
      </div>
    </TransitionLink>
  );
}

function BoardColumn({ stage, items, abbr }: { stage: ProjectStage; items: BoardItem[]; abbr: Map<string, string> }) {
  const [expanded, setExpanded] = useState(false);
  const headingId = useId();
  const forSm = items.filter(i => i.waitingOn.includes('SM')).length;
  const visible = expanded ? items : items.slice(0, COLUMN_PAGE);
  return (
    <section aria-labelledby={headingId} className="flex w-72 shrink-0 snap-start flex-col">
      <div className="mb-2 flex items-center gap-2 px-2">
        <h3 id={headingId} className="text-base font-semibold">
          {STAGE_DISPLAY_NAMES[stage]}
        </h3>
        {forSm > 0 && (
          <span className="rounded-sm bg-primary-subtle px-2 text-xs font-semibold text-primary-text">
            {forSm} pour vous
          </span>
        )}
        <span className="ml-auto text-sm tabular-nums text-muted-foreground">{items.length}</span>
      </div>
      <div className="flex-1 space-y-2 rounded-md bg-muted-subtle p-2">
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Aucun dossier à cette étape</p>
        ) : (
          <>
            {visible.map(item => (
              <BoardCard key={item.project.id} item={item} directionAbbr={abbr.get(item.project.directionId)} />
            ))}
            {items.length > COLUMN_PAGE && (
              <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => setExpanded(e => !e)}>
                {expanded
                  ? 'Réduire'
                  : items.length - COLUMN_PAGE === 1
                    ? 'Afficher l’autre dossier'
                    : `Afficher les ${items.length - COLUMN_PAGE} autres`}
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/**
 * Every dossier, one column per stage up to contractualisation: the "Par étape" view of /daos for the SM. What waits
 * on the SM is highlighted ("À vous"); the SM's to-do list itself is the inbox on the home page.
 * Reads the slim list of DashboardProjectsProvider.
 */
export function StageBoard() {
  const { projects, loaded, error, reload } = useDashboardProjects();
  const { directions } = useDirectionStore();
  const {
    values,
    applied,
    setFilter,
    reset: resetFilters,
    isFiltered,
  } = useUrlFilters({ params: BOARD_PARAMS, text: BOARD_TEXT, local: true });
  const query = values.query;
  const onlyMine = applied.turn === 'SM';
  const directionFilter = applied.direction;
  const scroller = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const searchId = useId();
  const directionId = useId();

  const abbr = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation || d.name])), [directions]);

  const items = useMemo(() => {
    const now = new Date();
    return projects
      .filter(p => COLUMNS.includes(p.stage as ProjectStage))
      .map(project => {
        const since = lastActivity(project);
        const hold = (project.followUp?.holders ?? [])
          .filter(h => h.kind !== 'legal')
          .sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || b.workingDays - a.workingDays)[0];
        return {
          project,
          waitingOn: rolesWaitedOn(project),
          hold,
          days: !hold && since ? Math.max(0, differenceInCalendarDays(now, since)) : undefined,
        };
      });
  }, [projects]);

  const filtered = useMemo(() => {
    const words = searchWords(query);
    return items.filter(({ project, waitingOn }) => {
      if (onlyMine && !waitingOn.includes('SM')) return false;
      if (directionFilter !== 'all' && project.directionId !== directionFilter) return false;
      return matchesSearch(words, [
        project.dao?.reference,
        project.dao?.title,
        project.name,
        abbr.get(project.directionId),
      ]);
    });
  }, [items, query, onlyMine, directionFilter, abbr]);

  // Only the directions that have a dossier on the board
  const directionOptions = useMemo(
    () =>
      [...new Set(items.map(i => i.project.directionId).filter((id): id is string => !!id))]
        .map(id => ({ id, label: abbr.get(id) ?? 'Direction inconnue' }))
        .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    [items, abbr]
  );

  const mineCount = useMemo(() => items.filter(i => i.waitingOn.includes('SM')).length, [items]);

  const updateArrows = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    updateArrows();
    el.addEventListener('scroll', updateArrows, { passive: true });
    const observer = new ResizeObserver(updateArrows);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', updateArrows);
      observer.disconnect();
    };
  }, [updateArrows, loaded, error]);

  const scrollBy = (direction: 1 | -1) =>
    scroller.current?.scrollBy({ left: direction * (288 + 16) * 2, behavior: 'smooth' });

  if (error) return <LoadError onRetry={reload} />;
  if (!loaded) return <DashboardSectionSkeleton variant="board" />;

  const filteredOut = filtered.length !== items.length;

  return (
    <section aria-labelledby="sm-board">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 id="sm-board" className="text-xl font-semibold tracking-tight">
                Appels d’offres par étape <span className="font-normal text-muted-foreground">{items.length}</span>
              </h2>
              <CardDescription>Toutes les directions. « À vous » signale ce qui attend le SM.</CardDescription>
            </div>
            {/* its line is kept when no filter is on, so filtering never moves the board */}
            <p
              className="flex min-h-8 items-center text-sm text-muted-foreground max-md:order-last max-md:min-h-10 max-md:w-full md:ml-auto"
              aria-live="polite"
            >
              {(filteredOut || isFiltered) && (
                <>
                  <span>{`${filtered.length} dossier${filtered.length > 1 ? 's' : ''} affiché${filtered.length > 1 ? 's' : ''} sur ${items.length}`}</span>
                  {isFiltered && (
                    <Button type="button" variant="ghost" size="sm" className="ml-2" onClick={resetFilters}>
                      Réinitialiser les filtres
                    </Button>
                  )}
                </>
              )}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="icon" onClick={() => scrollBy(-1)} disabled={!canPrev}>
                <ChevronLeft aria-hidden="true" />
                <span className="sr-only">Étapes précédentes</span>
              </Button>
              <Button type="button" variant="outline" size="icon" onClick={() => scrollBy(1)} disabled={!canNext}>
                <ChevronRight aria-hidden="true" />
                <span className="sr-only">Étapes suivantes</span>
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
            <div role="group" aria-label="Filtrer le tableau" className="flex flex-wrap gap-2 max-lg:w-full md:mr-auto">
              {[
                { mine: false, label: 'Tous', count: items.length },
                { mine: true, label: 'En attente du SM', count: mineCount },
              ].map(f => (
                <Button
                  key={f.label}
                  type="button"
                  variant={onlyMine === f.mine ? 'secondary' : 'outline'}
                  aria-pressed={onlyMine === f.mine}
                  onClick={() => setFilter('turn', f.mine ? 'SM' : ANY)}
                >
                  {f.label}
                  <span className="text-xs tabular-nums text-muted-foreground">{f.count}</span>
                </Button>
              ))}
            </div>
            {directionOptions.length > 1 && (
              <div className="w-full space-y-1 md:w-auto md:flex-1 lg:w-56 lg:flex-none">
                <label htmlFor={directionId} className="text-sm font-medium">
                  Direction
                </label>
                <Select value={directionFilter} onValueChange={value => setFilter('direction', value)}>
                  <SelectTrigger id={directionId}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les directions</SelectItem>
                    {directionOptions.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="w-full space-y-1 md:w-72">
              <label htmlFor={searchId} className="text-sm font-medium">
                Rechercher dans le tableau
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id={searchId}
                  type="search"
                  value={query}
                  onChange={e => setFilter('query', e.target.value)}
                  placeholder="Référence, intitulé, direction…"
                  className="pl-8"
                  autoComplete="off"
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <EmptyState title="Aucun appel d’offres en cours" />
          ) : (
            // Native horizontal scroll: touch, trackpad, Shift+wheel and the arrows above all work; it is focusable
            // so keyboard users can scroll it too
            <div
              ref={scroller}
              tabIndex={0}
              role="region"
              aria-label="Colonnes du tableau, défilement horizontal"
              className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {COLUMNS.map(stage => (
                <BoardColumn
                  key={stage}
                  stage={stage}
                  abbr={abbr}
                  items={filtered.filter(i => i.project.stage === stage)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
