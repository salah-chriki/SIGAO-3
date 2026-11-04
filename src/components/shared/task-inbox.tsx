'use client';

import { useId, useMemo, useState } from 'react';
import { CheckCircle2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TransitionLink } from '@/components/shared/transition-link';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { StageBadge, StatusBadge } from '@/components/ui/status-badge';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { format } from 'date-fns';
import { getRoleLabel } from '@/lib/role-labels';
import { isLongWait, LONG_WAIT_DAYS, type InboxTask } from '@/lib/task-inbox';
import { cn } from '@/lib/utils';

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

const days = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

type Filter = 'all' | 'correction' | 'long' | 'draft';

const FILTERS: { id: Filter; label: string; test: (t: InboxTask) => boolean }[] = [
  { id: 'all', label: 'Tous', test: () => true },
  { id: 'correction', label: 'Retournés', test: t => t.kind === 'correction' },
  { id: 'long', label: `En attente depuis ${LONG_WAIT_DAYS} jours ou plus`, test: isLongWait },
  { id: 'draft', label: 'Brouillons', test: t => t.kind === 'draft' },
];

/** Accent-insensitive "contains", so "reseau" finds "Réseau". */
const normalise = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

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
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const searchId = useId();
  const headingId = useId();

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map(f => [f.id, tasks.filter(f.test).length])) as Record<Filter, number>,
    [tasks]
  );
  // Only the filters that would show something, so no button leads to an empty list
  const availableFilters = FILTERS.filter(f => f.id === 'all' || counts[f.id] > 0);

  const visibleTasks = useMemo(() => {
    const test = FILTERS.find(f => f.id === filter)?.test ?? (() => true);
    const words = normalise(query.trim()).split(/\s+/).filter(Boolean);
    return tasks.filter(t => {
      if (!test(t)) return false;
      if (!words.length) return true;
      const haystack = normalise([t.reference, t.title, t.action, t.note, getRoleLabel(t.waitingFor)].join(' '));
      return words.every(w => haystack.includes(w));
    });
  }, [tasks, filter, query]);

  const filtered = filter !== 'all' || query.trim() !== '';
  const clearFilters = () => {
    setFilter('all');
    setQuery('');
  };

  const columns = useMemo(() => {
    const cols: DataTableColumn<InboxTask>[] = [
      {
        id: 'dossier',
        header: 'Dossier',
        sortValue: t => t.reference ?? t.title,
        cell: t => (
          <div className="min-w-[14rem] space-y-0.5">
            <TransitionLink
              href={`/dao/${t.projectId}`}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {t.reference ? <span className="font-mono">{t.reference}</span> : t.title}
            </TransitionLink>
            {t.reference && <p className="font-normal text-muted-foreground">{t.title}</p>}
          </div>
        ),
      },
      {
        id: 'action',
        header: 'Action à faire',
        sortValue: t => t.action,
        cell: t => (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{t.action}</span>
              {t.kind === 'correction' && <StatusBadge tone="danger">Retourné</StatusBadge>}
              {t.kind === 'draft' && <StatusBadge tone="neutral">Brouillon</StatusBadge>}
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
          cell: t => getRoleLabel(t.waitingFor),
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
          <div className="space-y-0.5 whitespace-nowrap">
            {isLongWait(t) ? (
              <StatusBadge tone="warning">{days(t.waitingDays)}</StatusBadge>
            ) : (
              <span>{t.waitingDays === 0 ? 'Aujourd’hui' : days(t.waitingDays)}</span>
            )}
            {t.since && <p className="text-muted-foreground">depuis le {format(t.since, 'dd/MM/yyyy')}</p>}
          </div>
        ),
    });
    return cols;
  }, [showWaitingFor, directionNames]);

  return (
    <Card className={className} aria-labelledby={headingId}>
      <CardHeader className="space-y-3">
        <div className="space-y-1.5">
          <h2 id={headingId} className="text-xl font-semibold leading-none tracking-tight">
            {title} <span className="font-normal text-muted-foreground">({tasks.length})</span>
          </h2>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {tasks.length > 0 && (
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div role="group" aria-label="Filtrer les dossiers" className="flex flex-wrap gap-2">
              {availableFilters.map(f => (
                <Button
                  key={f.id}
                  type="button"
                  size="sm"
                  variant={filter === f.id ? 'default' : 'outline'}
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                  <span
                    className={cn(
                      'rounded-full px-1.5 text-xs font-semibold',
                      filter === f.id ? 'bg-primary-foreground text-primary' : 'bg-muted text-foreground'
                    )}
                  >
                    {counts[f.id]}
                  </span>
                </Button>
              ))}
            </div>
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
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Référence, intitulé, action…"
                  className="pl-8"
                  autoComplete="off"
                />
              </div>
            </div>
          </div>
        )}
        {filtered && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {plural(visibleTasks.length, 'dossier affiché', 'dossiers affichés')} sur {tasks.length}
          </p>
        )}
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          rows={visibleTasks}
          pageSize={pageSize}
          renderCard={t => (
            <div className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <TransitionLink
                  href={`/dao/${t.projectId}`}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t.reference ? <span className="font-mono">{t.reference}</span> : t.title}
                </TransitionLink>
                <StageBadge stage={t.stage} />
              </div>
              {t.reference && <p className="text-muted-foreground">{t.title}</p>}
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {t.action}
                {t.kind === 'correction' && <StatusBadge tone="danger">Retourné</StatusBadge>}
                {t.kind === 'draft' && <StatusBadge tone="neutral">Brouillon</StatusBadge>}
              </p>
              {t.note && <p className="text-muted-foreground">{t.note}</p>}
              <p className="text-muted-foreground">
                {showWaitingFor && (
                  <>
                    En attente de <span className="font-medium text-foreground">{getRoleLabel(t.waitingFor)}</span>
                    {t.directionId && directionNames?.get(t.directionId) && ` (${directionNames.get(t.directionId)})`}
                    {' · '}
                  </>
                )}
                {t.waitingDays === undefined ? (
                  'Date inconnue'
                ) : isLongWait(t) ? (
                  <StatusBadge tone="warning">{days(t.waitingDays)}</StatusBadge>
                ) : t.waitingDays === 0 ? (
                  'Aujourd’hui'
                ) : (
                  `depuis ${days(t.waitingDays)}`
                )}
              </p>
            </div>
          )}
          getRowId={t => t.id}
          caption={title}
          rowClassName={t => cn(isLongWait(t) && 'bg-warning/5')}
          emptyState={
            filtered ? (
              <span className="inline-flex flex-col items-center gap-3">
                Aucun dossier ne correspond à ces filtres.
                <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                  <X aria-hidden="true" />
                  Effacer les filtres
                </Button>
              </span>
            ) : (
              <span className="inline-flex flex-col items-center gap-2">
                <CheckCircle2 className="h-8 w-8 text-success" aria-hidden="true" />
                {emptyMessage}
              </span>
            )
          }
        />
      </CardContent>
    </Card>
  );
}
