'use client';

import { useId, useMemo } from 'react';
import { CheckCircle2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TransitionLink } from '@/components/shared/transition-link';
import {
  ROW_CONTROL,
  ROW_CHEVRON_COLUMN,
  ROW_LINK,
  ROW_LINK_TEXT,
  ROW_TARGET,
  RowChevron,
} from '@/components/shared/row-link';
import { ANY, useUrlFilters } from '@/hooks/use-url-filters';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { StageBadge, StatusBadge } from '@/components/ui/status-badge';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { format } from 'date-fns';
import { getRoleFullName, getRoleLabel } from '@/lib/role-labels';
import { isLongWait, type InboxTask } from '@/lib/task-inbox';
import { LEVEL_LABELS, workingDaysText } from '@/lib/follow-up';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/ui/empty-state';
import { matchesSearch, searchWords } from '@/lib/search-text';
import type { UserRole } from '@/lib/types';

/** Workflow order of the roles a task can wait on, for the supervision filter */
const ROLE_ORDER: UserRole[] = ['ST', 'SM', 'CE', 'SB', 'SOR', 'TP'];

export interface TaskInboxProps {
  tasks: InboxTask[];
  /** Section heading (an h2: the page's h1 is in the PageHeader above). */
  title: string;
  description?: string;
  /** Supervision view: adds "En attente de" and "Direction" columns. */
  showWaitingFor?: boolean;
  /** Direction id → abbreviation, for the supervision view. */
  directionNames?: Map<string, string>;
  emptyMessage?: string;
  className?: string;
  /** Rows per page before the user changes it. A dashboard section stays short. */
  pageSize?: number;
}

/** The wait with its unit: « 4 j. ouvrés » from the API's follow-up, « 4 jours » only when it did not load. */
const waitText = (t: InboxTask, n: number) =>
  t.waitUnit === 'working' ? workingDaysText(n) : `${n} jour${n > 1 ? 's' : ''}`;

/** « Attente longue » / « Bloqué »: the level the list and the dossier page show, with the stage's thresholds. */
function LevelBadge({ task: t }: { task: InboxTask }) {
  if (!isLongWait(t) || !t.level) return null;
  return <StatusBadge tone={t.level === 'critical' ? 'danger' : 'warning'}>{LEVEL_LABELS[t.level]}</StatusBadge>;
}
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** The dossier opened on its Action tab: that is where the task is done. */
const taskHref = (t: InboxTask) => `/dao/${t.projectId}?tab=action`;

/** Below this many tasks the list fits on one screen: no search box, it would only add noise. */
const SEARCH_FROM = 6;

/**
 * The dossier's name, the same on every row whether or not it has a reference yet: the reference (muted, mono) then
 * the title, on at most `lines` lines. Hovering anywhere on the row underlines the title (the row is a `group`).
 */
function DossierLink({ task: t, clamp = 'line-clamp-2' }: { task: InboxTask; clamp?: string }) {
  return (
    <TransitionLink href={taskHref(t)} data-row-link className={ROW_LINK}>
      <span className={clamp} title={t.title}>
        {t.reference && (
          <span data-reference className="mr-2 font-mono font-normal text-muted-foreground">
            {t.reference}
          </span>
        )}
        <span className={ROW_LINK_TEXT}>{t.title}</span>
      </span>
    </TransitionLink>
  );
}

function KindBadge({ task: t }: { task: InboxTask }) {
  if (t.kind === 'correction') return <StatusBadge tone="danger">Retourné</StatusBadge>;
  if (t.kind === 'draft') return <StatusBadge tone="neutral">Brouillon</StatusBadge>;
  return null;
}

type Filter = 'all' | 'correction' | 'long' | 'draft';

const FILTERS: { id: Filter; label: string; test: (t: InboxTask) => boolean }[] = [
  { id: 'all', label: 'Tous', test: () => true },
  { id: 'correction', label: 'Retournés', test: t => t.kind === 'correction' },
  { id: 'long', label: 'Attente longue ou bloqué', test: isLongWait },
  { id: 'draft', label: 'Brouillons', test: t => t.kind === 'draft' },
];

/**
 * The inbox's filters in the URL, so a refresh, a shared link and Back show the same queue. « dossiers_de », not
 * « direction »: that one is the page's own filter, in its header (SupervisionProvider).
 */
const INBOX_PARAMS = { filter: 'filtre', query: 'q', role: 'attente', direction: 'dossiers_de' } as const;
const INBOX_TEXT = ['query'] as const;

/** The dossiers waiting for an action, as a sortable table with the next action on each row. */
export function TaskInbox({
  tasks,
  title,
  description,
  showWaitingFor = false,
  directionNames,
  emptyMessage = 'Aucun dossier n’attend votre action pour le moment.',
  className,
  pageSize = 10,
}: TaskInboxProps) {
  const {
    values,
    applied,
    setFilter,
    reset: clearFilters,
    isFiltered: filtered,
  } = useUrlFilters({
    params: INBOX_PARAMS,
    text: INBOX_TEXT,
    local: true,
  });
  const query = values.query;
  const filter: Filter = FILTERS.find(f => f.id === applied.filter)?.id ?? 'all';
  // Supervision only: whose turn it is and which direction ('all': no filter)
  const role = showWaitingFor ? applied.role : ANY;
  const direction = showWaitingFor ? applied.direction : ANY;
  const searchId = useId();
  const headingId = useId();
  const roleId = useId();
  const directionId = useId();

  // The options are the values the queue holds, so no choice leads to an empty list
  const roleOptions = useMemo(() => {
    const present = new Set(tasks.map(t => t.waitingFor));
    return ROLE_ORDER.filter(r => present.has(r));
  }, [tasks]);
  const directionOptions = useMemo(() => {
    const ids = [...new Set(tasks.map(t => t.directionId).filter((id): id is string => !!id))];
    return ids
      .map(id => ({ id, label: directionNames?.get(id) ?? 'Direction inconnue' }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }, [tasks, directionNames]);

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map(f => [f.id, tasks.filter(f.test).length])) as Record<Filter, number>,
    [tasks]
  );
  // Only the filters that would show something, so no button leads to an empty list; "Tous" alone filters nothing
  const availableFilters = FILTERS.filter(f => f.id === 'all' || f.id === filter || counts[f.id] > 0);
  const showFilterButtons = availableFilters.length > 1;
  const showSearch = tasks.length >= SEARCH_FROM || query !== '';
  const showRoleFilter = showWaitingFor && (roleOptions.length > 1 || role !== 'all');
  const showDirectionFilter = showWaitingFor && (directionOptions.length > 1 || direction !== 'all');
  const showToolbar = showFilterButtons || showSearch || showRoleFilter || showDirectionFilter;

  const visibleTasks = useMemo(() => {
    const test = FILTERS.find(f => f.id === filter)?.test ?? (() => true);
    const words = searchWords(query);
    return tasks.filter(
      t =>
        test(t) &&
        (role === 'all' || t.waitingFor === role) &&
        (direction === 'all' || t.directionId === direction) &&
        matchesSearch(words, [
          t.reference,
          t.title,
          t.action,
          t.note,
          getRoleLabel(t.waitingFor),
          getRoleFullName(t.waitingFor),
        ])
    );
  }, [tasks, filter, query, role, direction]);

  const columns = useMemo(() => {
    const cols: DataTableColumn<InboxTask>[] = [
      {
        id: 'dossier',
        header: 'Dossier',
        sortValue: t => t.reference ?? t.title,
        cell: t => (
          <div className="min-w-44">
            <DossierLink task={t} />
          </div>
        ),
      },
      {
        id: 'action',
        header: 'Action à faire',
        sortValue: t => t.action,
        cell: t => (
          <div className="min-w-40 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{t.action}</span>
              <KindBadge task={t} />
            </div>
            {t.note && <p className="text-muted-foreground">{t.note}</p>}
          </div>
        ),
      },
      { id: 'stage', header: 'Étape', cell: t => <StageBadge stage={t.stage} />, sortValue: t => t.stage },
    ];
    if (showWaitingFor) {
      cols.push(
        {
          id: 'waitingFor',
          header: 'En attente de',
          className: 'whitespace-nowrap',
          cell: t => (
            <p className="font-medium">
              {/* Above the row link, so its tooltip still shows where the full name is hidden */}
              <abbr title={getRoleFullName(t.waitingFor)} className={cn(ROW_CONTROL, 'cursor-help no-underline')}>
                {getRoleLabel(t.waitingFor)}
              </abbr>
              <span className="block font-normal text-muted-foreground max-2xl:sr-only">
                {getRoleFullName(t.waitingFor)}
              </span>
            </p>
          ),
          sortValue: t => t.waitingFor,
        },
        {
          id: 'direction',
          header: 'Direction',
          cell: t => (t.directionId && directionNames?.get(t.directionId)) || '—',
          sortValue: t => (t.directionId && directionNames?.get(t.directionId)) || '',
        }
      );
    }
    cols.push({
      id: 'waiting',
      header: 'En attente depuis',
      sortValue: t => t.waitingDays,
      cell: t =>
        t.waitingDays === undefined ? (
          '—'
        ) : (
          <div className="space-y-1 whitespace-nowrap">
            <span className="flex flex-wrap items-center gap-2">
              {t.waitingDays === 0 ? 'Aujourd’hui' : waitText(t, t.waitingDays)}
              <LevelBadge task={t} />
            </span>
            {/* Say which date the wait counts from: the arrival at this service, or the latest recorded action */}
            {t.since && t.waitingDays > 0 && (
              <p
                className="text-muted-foreground"
                title={
                  t.waitUnit === 'working'
                    ? 'Date d’arrivée du dossier chez ce service'
                    : 'Date de la dernière action enregistrée sur le dossier'
                }
              >
                depuis le {format(t.since, 'dd/MM/yyyy')}
              </p>
            )}
          </div>
        ),
    });
    // A visible sign that the row opens the dossier; the row link itself is the dossier name
    cols.push({
      id: 'open',
      header: <span className="sr-only">Ouvrir</span>,
      headerLabel: 'Ouvrir',
      className: cn(ROW_CHEVRON_COLUMN, 'pointer-events-none'),
      cell: () => <RowChevron />,
    });
    return cols;
  }, [showWaitingFor, directionNames]);

  return (
    <Card className={className} aria-labelledby={headingId}>
      <CardHeader className="space-y-3">
        {/* The filtered count shares the description's line, which is there before any filter is: nothing moves */}
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div className="space-y-1">
            <h2 id={headingId} className="text-xl font-semibold tracking-tight">
              {title} <span className="font-normal text-muted-foreground">{tasks.length}</span>
            </h2>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          {tasks.length > 0 && showToolbar && (
            <p className="min-h-5 text-sm text-muted-foreground max-md:w-full" aria-live="polite">
              {filtered && `${plural(visibleTasks.length, 'dossier affiché', 'dossiers affichés')} sur ${tasks.length}`}
            </p>
          )}
        </div>
        {tasks.length > 0 && showToolbar && (
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
            {showFilterButtons && (
              <div
                role="group"
                aria-label="Filtrer les dossiers"
                className={cn('flex flex-wrap gap-2 md:mr-auto', showWaitingFor && 'max-xl:w-full')}
              >
                {availableFilters.map(f => (
                  <Button
                    key={f.id}
                    type="button"
                    variant={filter === f.id ? 'secondary' : 'outline'}
                    aria-pressed={filter === f.id}
                    onClick={() => setFilter('filter', f.id)}
                  >
                    {f.label}
                    <span className="text-xs tabular-nums text-muted-foreground">{counts[f.id]}</span>
                  </Button>
                ))}
              </div>
            )}
            {showRoleFilter && (
              <div className="w-full space-y-1 md:w-auto md:flex-1 xl:w-48 xl:flex-none">
                <Label htmlFor={roleId}>En attente de</Label>
                <Select value={role} onValueChange={value => setFilter('role', value)}>
                  <SelectTrigger id={roleId}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tout le monde</SelectItem>
                    {roleOptions.map(r => (
                      <SelectItem key={r} value={r}>
                        {getRoleLabel(r)} — {getRoleFullName(r)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {showDirectionFilter && (
              <div className="w-full space-y-1 md:w-auto md:flex-1 xl:w-40 xl:flex-none">
                <Label htmlFor={directionId}>Direction</Label>
                <Select value={direction} onValueChange={value => setFilter('direction', value)}>
                  <SelectTrigger id={directionId}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes</SelectItem>
                    {directionOptions.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {showSearch && (
              <div className="w-full space-y-1 md:w-72">
                <label htmlFor={searchId} className="text-sm font-medium">
                  Rechercher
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
                    placeholder="Référence, intitulé, action…"
                    className="pl-8"
                    autoComplete="off"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          rows={visibleTasks}
          pageSize={pageSize}
          urlPrefix=""
          renderCard={t => (
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <DossierLink task={t} clamp="line-clamp-3" />
                </div>
                <RowChevron className="mt-1" />
              </div>
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {t.action}
                <KindBadge task={t} />
              </p>
              {t.note && <p className="text-muted-foreground">{t.note}</p>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-2 text-muted-foreground">
                <StageBadge stage={t.stage} />
                <p>
                  {showWaitingFor && (
                    <>
                      En attente du <span className="font-medium text-foreground">{getRoleFullName(t.waitingFor)}</span>
                      {t.directionId && directionNames?.get(t.directionId) && ` (${directionNames.get(t.directionId)})`}
                      {' · '}
                    </>
                  )}
                  {t.waitingDays === undefined ? (
                    'Date inconnue'
                  ) : (
                    <>
                      {`En attente depuis ${t.waitingDays === 0 ? 'aujourd’hui' : waitText(t, t.waitingDays)}`}{' '}
                      <LevelBadge task={t} />
                    </>
                  )}
                </p>
              </div>
            </div>
          )}
          getRowId={t => t.id}
          caption={title}
          rowClassName={t =>
            cn(
              ROW_TARGET,
              t.level === 'warning' && 'row-surface-warning',
              t.level === 'critical' && 'row-surface-critical'
            )
          }
          emptyState={
            filtered ? (
              <EmptyState
                compact
                title="Aucun résultat"
                description="Aucun dossier ne correspond à ces filtres."
                action={
                  <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                    <X aria-hidden="true" />
                    Effacer les filtres
                  </Button>
                }
              />
            ) : (
              <EmptyState compact title={emptyMessage} icon={CheckCircle2} />
            )
          }
        />
      </CardContent>
    </Card>
  );
}
