'use client';

import { useMemo } from 'react';
import type { Market, Project, User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { useDirectionStore } from '@/stores/direction-store';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { DashboardSectionSkeleton } from '@/components/ui/loading-skeletons';
import { Reference } from '@/components/shared/dao-table-cells';
import { ROW_CHEVRON_COLUMN, ROW_LINK, ROW_LINK_TEXT, ROW_TARGET, RowChevron } from '@/components/shared/row-link';
import { cn } from '@/lib/utils';
import { TransitionLink } from '@/components/shared/transition-link';
import { PROJECT_STAGES } from '@/lib/organization';
import { awaitsSbBudget } from '@/lib/task-inbox';
import { formatMAD } from '@/lib/format-amount';

interface SbDashboardProps {
  user: User;
}

interface Engagement {
  id: string;
  project: Project;
  market: Market;
  /** Awarded amount when known (slim list), else null */
  amount: number | null;
}

/** A market waits on the SB once the holder and the ST have signed and the SM has approved it (task-inbox.ts). */
const awaitsBudget = awaitsSbBudget;

/**
 * The SB's budget engagements, one row per market (a dossier can have several), with the awarded amount to engage.
 * The estimations to validate are in the inbox above and are not repeated here.
 */
export default function SbDashboard(_props: SbDashboardProps) {
  const { projects, loaded, error } = useDashboardProjects();
  const { directions } = useDirectionStore();
  const abbr = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation || d.name])), [directions]);

  const engagements = useMemo(() => {
    const rows: Engagement[] = [];
    for (const project of projects) {
      if (project.stage !== PROJECT_STAGES.CONTRACTING) continue;
      (project.markets ?? []).forEach((market, index) => {
        if (!awaitsBudget(market)) return;
        rows.push({
          id: market.id ?? `${project.id}-${index}`,
          project,
          market,
          amount: typeof market.awardedAmount === 'number' && market.awardedAmount > 0 ? market.awardedAmount : null,
        });
      });
    }
    return rows;
  }, [projects]);

  const total = engagements.reduce((sum, e) => sum + (e.amount ?? 0), 0);

  const columns = useMemo<DataTableColumn<Engagement>[]>(
    () => [
      {
        id: 'dossier',
        header: 'Dossier',
        sortValue: e => e.project.dao?.reference ?? e.project.name,
        cell: e => (
          <div className="min-w-56 space-y-1">
            <TransitionLink href={`/dao/${e.project.id}?tab=action`} data-row-link className={ROW_LINK}>
              <span className={ROW_LINK_TEXT}>
                {e.project.dao?.reference ? <Reference value={e.project.dao.reference} /> : e.project.name}
              </span>
            </TransitionLink>
            {e.project.dao?.reference && (
              <p className="line-clamp-2 text-muted-foreground" title={e.project.name}>
                {e.project.name}
              </p>
            )}
          </div>
        ),
      },
      {
        id: 'market',
        header: 'Marché',
        sortValue: e => e.market.reference ?? '',
        cell: e => <Reference value={e.market.reference} />,
      },
      {
        id: 'direction',
        header: 'Direction',
        sortValue: e => abbr.get(e.project.directionId) ?? '',
        cell: e => abbr.get(e.project.directionId) ?? '—',
      },
      {
        id: 'amount',
        header: 'Montant attribué',
        align: 'right',
        sortValue: e => e.amount,
        cell: e => (
          <span className="whitespace-nowrap tabular-nums">{e.amount === null ? '—' : formatMAD(e.amount)}</span>
        ),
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
    <section aria-labelledby="sb-engagements">
      <Card>
        <CardHeader>
          <h2 id="sb-engagements" className="text-xl font-semibold tracking-tight">
            Marchés en attente d’engagement budgétaire{' '}
            <span className="font-normal text-muted-foreground">{engagements.length}</span>
          </h2>
          <CardDescription>
            Un marché par ligne, signé par le titulaire et le ST et approuvé par le SM.
            {total > 0 && (
              <>
                {' '}
                Total à engager : <span className="font-semibold text-foreground tabular-nums">{formatMAD(total)}</span>
                .
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            rows={engagements}
            getRowId={e => e.id}
            caption="Marchés en attente d’engagement budgétaire"
            pageSize={10}
            urlPrefix="marches_"
            rowClassName={() => ROW_TARGET}
            renderCard={e => (
              <div className="space-y-2">
                <TransitionLink href={`/dao/${e.project.id}?tab=action`} data-row-link className={ROW_LINK}>
                  <span className={ROW_LINK_TEXT}>
                    {e.project.dao?.reference ? <Reference value={e.project.dao.reference} /> : e.project.name}
                  </span>
                </TransitionLink>
                {e.project.dao?.reference && <p className="text-muted-foreground">{e.project.name}</p>}
                <p className="text-muted-foreground">
                  Marché <span className="font-mono text-foreground">{e.market.reference || '—'}</span>
                  {abbr.get(e.project.directionId) && ` · ${abbr.get(e.project.directionId)}`}
                </p>
                <p className="font-semibold tabular-nums">{e.amount === null ? '—' : formatMAD(e.amount)}</p>
              </div>
            )}
            emptyState={<EmptyState compact title="Aucun marché n’attend d’engagement budgétaire pour le moment" />}
          />
        </CardContent>
      </Card>
    </section>
  );
}
