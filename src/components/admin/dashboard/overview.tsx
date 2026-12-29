'use client';

import type { HistoryEvent, ProjectKpis } from '@/lib/types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { getProjectsForKpis, getRecentHistory } from '@/lib/data';
import {
  ActivityCardSkeleton,
  ChartCardSkeleton,
  KpiGridSkeleton,
  LoadingRegion,
  OverviewFiguresSkeleton,
} from '@/components/ui/loading-skeletons';
import { LoadError } from '@/components/shared/load-error';
import { PAGE_STACK } from '@/lib/page-frames';
import { useSupervision } from './supervision-context';

// Dynamic imports: recharts stays out of the first load
const DashboardKpis = dynamic(
  () => import('@/components/admin/dashboard/dashboard-kpis').then(mod => mod.DashboardKpis),
  { loading: () => <KpiGridSkeleton trend />, ssr: false }
);
const RecentActivity = dynamic(
  () => import('@/components/admin/dashboard/recent-activity').then(mod => mod.RecentActivity),
  { loading: () => <ActivityCardSkeleton />, ssr: false }
);
const ProjectsByStageChart = dynamic(() => import('@/components/admin/reports/projects-by-stage-chart'), {
  loading: () => <ChartCardSkeleton bars={7} />,
  ssr: false,
});
const ProjectsByDirectionChart = dynamic(() => import('@/components/admin/reports/projects-by-direction-chart'), {
  loading: () => <ChartCardSkeleton bars={5} />,
  ssr: false,
});

const ACTIVITY_STEP = 10;
const ACTIVITY_MAX = 50;

/**
 * Admin / Consultant overview (/reports): figures, the dossiers by stage and by direction, the recent activity.
 * The direction filter is in the page header (SupervisionProvider); "Actions en attente" is the supervision inbox's
 * count for that filter, so it matches the home page.
 */
export function AdminOverview() {
  const { direction, tasks } = useSupervision();

  const [kpis, setKpis] = useState<ProjectKpis[] | null>(null);
  // the attempt that failed: a new attempt is not in error until it fails too
  const [kpisFailedAt, setKpisFailedAt] = useState<number | null>(null);
  const [kpisAttempt, setKpisAttempt] = useState(0);
  const kpisError = kpisFailedAt === kpisAttempt;

  const [history, setHistory] = useState<HistoryEvent[] | null>(null);
  const [historyFailedFor, setHistoryFailedFor] = useState<string | null>(null);
  const [historyLimit, setHistoryLimit] = useState(ACTIVITY_STEP);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let current = true;
    getProjectsForKpis()
      .then(list => current && setKpis(list))
      .catch(() => current && setKpisFailedAt(kpisAttempt));
    return () => {
      current = false;
    };
  }, [kpisAttempt]);

  const filtered = direction !== 'all';

  // The feed is filtered by direction on the server, before the limit: a quiet direction still shows its own latest
  // events (filtering a window of the 100 latest events here left it empty)
  const historyKey = `${historyLimit}
${filtered ? direction : ''}
${historyAttempt}`;
  const historyError = historyFailedFor === historyKey;
  useEffect(() => {
    let current = true;
    getRecentHistory(historyLimit, filtered ? direction : undefined)
      .then(list => current && setHistory(list))
      .catch(() => current && setHistoryFailedFor(historyKey))
      .finally(() => current && setLoadingMore(false));
    return () => {
      current = false;
    };
  }, [historyLimit, filtered, direction, historyAttempt, historyKey]);

  const projects = useMemo(
    () => (kpis && filtered ? kpis.filter(p => p.directionId === direction) : kpis),
    [kpis, filtered, direction]
  );

  const visibleHistory = history;

  // More can be loaded while the last fetch came back full and the feed is under its cap
  const canShowMore = !!history && historyLimit < ACTIVITY_MAX && history.length >= historyLimit;

  const showMore = useCallback(() => {
    setLoadingMore(true);
    setHistoryLimit(n => Math.min(n + ACTIVITY_STEP, ACTIVITY_MAX));
  }, []);

  return (
    <div className={PAGE_STACK}>
      {kpisError ? (
        <LoadError title="Les chiffres n’ont pas pu être chargés" onRetry={() => setKpisAttempt(n => n + 1)} />
      ) : !projects ? (
        // The charts keep their 3 / 2 columns while loading, so nothing reflows when they arrive
        <LoadingRegion label="Chargement des chiffres" className={PAGE_STACK}>
          <OverviewFiguresSkeleton />
        </LoadingRegion>
      ) : (
        <>
          <DashboardKpis projects={projects} tasks={tasks} />
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="min-w-0 lg:col-span-3">
              <ProjectsByStageChart projects={projects} />
            </div>
            <div className="min-w-0 lg:col-span-2">
              <ProjectsByDirectionChart projects={projects} />
            </div>
          </div>
        </>
      )}

      {historyError ? (
        <LoadError title="L’activité récente n’a pas pu être chargée" onRetry={() => setHistoryAttempt(n => n + 1)} />
      ) : !visibleHistory ? (
        <LoadingRegion label="Chargement de l’activité récente">
          <ActivityCardSkeleton />
        </LoadingRegion>
      ) : (
        <RecentActivity
          history={visibleHistory}
          filtered={filtered}
          onShowMore={canShowMore ? showMore : undefined}
          loadingMore={loadingMore}
        />
      )}
    </div>
  );
}
