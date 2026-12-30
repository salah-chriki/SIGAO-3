'use client';

import { useMemo } from 'react';
import { format } from 'date-fns';
import type { Project, User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { useDirectionStore } from '@/stores/direction-store';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { StageBadge, StatusBadge } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { DashboardSectionSkeleton } from '@/components/ui/loading-skeletons';
import { Reference } from '@/components/shared/dao-table-cells';
import { ROW_CHEVRON_COLUMN, ROW_LINK, ROW_LINK_TEXT, ROW_TARGET, RowChevron } from '@/components/shared/row-link';
import { cn } from '@/lib/utils';
import { TransitionLink } from '@/components/shared/transition-link';
import { HISTORY_ACTIONS } from '@/lib/organization';

interface CeDashboardProps {
  user: User;
}

interface Decision {
  id: string;
  project: Project;
  validated: boolean;
  date: Date;
}

const toDate = (value: Date | string | undefined) => {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

/**
 * The CE's record: the DAOs they validated or sent back, latest first, and where each one is now. What waits on the
 * CE is in the inbox above and is not repeated here.
 */
export default function CeDashboard(_props: CeDashboardProps) {
  const { projects, loaded, error } = useDashboardProjects();
  const { directions } = useDirectionStore();
  const abbr = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation || d.name])), [directions]);

  const decisions = useMemo(() => {
    const rows: Decision[] = [];
    for (const project of projects) {
      // The latest CE decision on each dossier
      let latest: Decision | undefined;
      for (const event of project.history ?? []) {
        const validated = event.action === HISTORY_ACTIONS.DAO_VALIDATED_CE;
        if (!validated && event.action !== HISTORY_ACTIONS.DAO_REVISION_REQUEST_CE) continue;
        const date = toDate(event.actionDate) ?? toDate(event.timestamp);
        if (!date) continue;
        if (!latest || date > latest.date) latest = { id: project.id ?? '', project, validated, date };
      }
      if (latest) rows.push(latest);
    }
    return rows.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [projects]);

  const columns = useMemo<DataTableColumn<Decision>[]>(
    () => [
      {
        id: 'dossier',
        header: 'Dossier',
        sortValue: d => d.project.dao?.reference ?? d.project.name,
        cell: d => (
          <div className="min-w-56 space-y-1">
            <TransitionLink href={`/dao/${d.project.id}`} data-row-link className={ROW_LINK}>
              <span className={ROW_LINK_TEXT}>
                {d.project.dao?.reference ? <Reference value={d.project.dao.reference} /> : d.project.name}
              </span>
            </TransitionLink>
            {d.project.dao?.reference && (
              <p className="line-clamp-2 text-muted-foreground" title={d.project.name}>
                {d.project.name}
              </p>
            )}
          </div>
        ),
      },
      {
        id: 'direction',
        header: 'Direction',
        sortValue: d => abbr.get(d.project.directionId) ?? '',
        cell: d => abbr.get(d.project.directionId) ?? '—',
      },
      {
        id: 'decision',
        header: 'Votre avis',
        sortValue: d => (d.validated ? 0 : 1),
        cell: d =>
          d.validated ? (
            <StatusBadge tone="success">Validé</StatusBadge>
          ) : (
            <StatusBadge tone="danger">Révision demandée</StatusBadge>
          ),
      },
      { id: 'date', header: 'Date', sortValue: d => d.date, cell: d => format(d.date, 'dd/MM/yyyy') },
      {
        id: 'stage',
        header: 'Étape actuelle',
        sortValue: d => d.project.stage,
        cell: d => <StageBadge stage={d.project.stage} />,
      },
      {
        id: 'open',
        header: <span className="sr-only">Ouvrir</span>,
        headerLabel: 'Ouvrir',
        className: cn(ROW_CHEVRON_COLUMN, 'pointer-events-none'),
        cell: () => <RowChevron />,
      },
    ],
    [abbr]
  );

  if (error) return null;
  if (!loaded) return <DashboardSectionSkeleton variant="table" />;

  return (
    <section aria-labelledby="ce-decisions">
      <Card>
        <CardHeader>
          <h2 id="ce-decisions" className="text-xl font-semibold tracking-tight">
            Mes derniers avis <span className="font-normal text-muted-foreground">{decisions.length}</span>
          </h2>
          <CardDescription>
            Les DAO que vous avez validés ou renvoyés pour révision, toutes directions, et leur étape actuelle.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            rows={decisions}
            getRowId={d => d.id}
            caption="Mes derniers avis"
            pageSize={10}
            urlPrefix="avis_"
            rowClassName={() => ROW_TARGET}
            renderCard={d => (
              <div className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <TransitionLink href={`/dao/${d.project.id}`} data-row-link className={ROW_LINK}>
                    <span className={ROW_LINK_TEXT}>
                      {d.project.dao?.reference ? <Reference value={d.project.dao.reference} /> : d.project.name}
                    </span>
                  </TransitionLink>
                  <span className="flex items-center gap-2">
                    <StageBadge stage={d.project.stage} />
                    <RowChevron />
                  </span>
                </div>
                {d.project.dao?.reference && <p className="text-muted-foreground">{d.project.name}</p>}
                <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  {d.validated ? (
                    <StatusBadge tone="success">Validé</StatusBadge>
                  ) : (
                    <StatusBadge tone="danger">Révision demandée</StatusBadge>
                  )}
                  le {format(d.date, 'dd/MM/yyyy')}
                  {abbr.get(d.project.directionId) && ` · ${abbr.get(d.project.directionId)}`}
                </p>
              </div>
            )}
            emptyState={
              <EmptyState
                compact
                title="Aucun avis pour le moment"
                description="Les DAO que vous validerez ou renverrez pour révision apparaîtront ici."
              />
            }
          />
        </CardContent>
      </Card>
    </section>
  );
}
