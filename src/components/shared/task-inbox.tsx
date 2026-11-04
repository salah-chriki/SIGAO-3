'use client';

import { useMemo } from 'react';
import { CheckCircle2 } from 'lucide-react';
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
}

const days = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;

/** The dossiers waiting for an action, as a sortable table with the next action on each row. */
export function TaskInbox({
  tasks,
  title,
  description,
  showWaitingFor = false,
  directionNames,
  emptyMessage = 'Aucun dossier n’attend votre action pour le moment.',
  className,
}: TaskInboxProps) {
  const longWaits = tasks.filter(isLongWait).length;
  const corrections = tasks.filter(t => t.kind === 'correction').length;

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
    <Card className={className}>
      <CardHeader>
        <h2 className="text-xl font-semibold leading-none tracking-tight">
          {title} <span className="font-normal text-muted-foreground">({tasks.length})</span>
        </h2>
        {description && <CardDescription>{description}</CardDescription>}
        {(longWaits > 0 || corrections > 0) && (
          <p className="flex flex-wrap gap-2 pt-1" aria-live="polite">
            {corrections > 0 && (
              <StatusBadge tone="danger">
                {corrections} dossier{corrections > 1 ? 's' : ''} retourné{corrections > 1 ? 's' : ''}
              </StatusBadge>
            )}
            {longWaits > 0 && (
              <StatusBadge tone="warning">
                {longWaits} en attente depuis {LONG_WAIT_DAYS} jours ou plus
              </StatusBadge>
            )}
          </p>
        )}
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          rows={tasks}
          getRowId={t => t.id}
          caption={title}
          rowClassName={t => cn(isLongWait(t) && 'bg-warning/5')}
          emptyState={
            <span className="inline-flex flex-col items-center gap-2">
              <CheckCircle2 className="h-8 w-8 text-success" aria-hidden="true" />
              {emptyMessage}
            </span>
          }
        />
      </CardContent>
    </Card>
  );
}
