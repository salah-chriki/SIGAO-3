'use client';

import type { User } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useEffect, useMemo, useState } from 'react';
import { hasDirectionalAccess, isUserAuditor } from '@/lib/role-permissions';
import dynamic from 'next/dynamic';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

const KpisSkeleton = () => (
  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
    <Skeleton className="h-28" />
    <Skeleton className="h-28" />
    <Skeleton className="h-28" />
    <Skeleton className="h-28" />
  </div>
);

const ChartSkeleton = () => <Skeleton className="h-[400px]" />;

// Dynamic imports for better performance
const DashboardKpis = dynamic(() => import('@/components/admin/dashboard/dashboard-kpis').then(mod => mod.DashboardKpis), { loading: () => <KpisSkeleton />, ssr: false });
const RecentActivity = dynamic(() => import('@/components/admin/dashboard/recent-activity').then(mod => mod.RecentActivity), { loading: () => <ChartSkeleton />, ssr: false });
const ProjectsByStageChart = dynamic(() => import('@/components/admin/reports/projects-by-stage-chart'), { loading: () => <ChartSkeleton />, ssr: false });
const ProjectsByDirectionChart = dynamic(() => import('@/components/admin/reports/projects-by-direction-chart'), { loading: () => <ChartSkeleton />, ssr: false });
const PendingActionsWidget = dynamic(() => import('@/components/admin/dashboard/pending-actions-widget').then(mod => mod.PendingActionsWidget), { loading: () => <ChartSkeleton />, ssr: false });


interface AdminDashboardProps {
  user: User;
}

export default function AdminDashboard({ user }: AdminDashboardProps) {
  const { projectsForKpis, fetchProjectsForKpis, recentHistory, fetchRecentHistory } = useProjectStore();
  const { directions } = useDirectionStore();
  const [directionFilter, setDirectionFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        setIsLoading(true);
        await Promise.all([
          fetchProjectsForKpis(),
          fetchRecentHistory(),
        ]);
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [fetchProjectsForKpis, fetchRecentHistory]);

  const filteredProjects = useMemo(() => {
    let baseProjects = projectsForKpis;

    // If Auditor, limit base projects to those they have access to
    if (isUserAuditor(user)) {
      baseProjects = projectsForKpis.filter(p =>
        hasDirectionalAccess(user, p.directionId)
      );
    }

    if (directionFilter === 'all') {
      return baseProjects;
    }
    return baseProjects.filter(p => p.directionId === directionFilter);
  }, [projectsForKpis, directionFilter, user]);

  const accessibleDirections = useMemo(() => {
    if (!isUserAuditor(user)) return directions.filter(d => d.id !== 'dir-admin');

    return directions.filter(d =>
      d.id !== 'dir-admin' && hasDirectionalAccess(user, d.id)
    );
  }, [directions, user]);

  const filteredHistory = useMemo(() => {
    if (!isUserAuditor(user)) return recentHistory;

    // Get IDs of accessible projects to filter history
    const accessibleProjectIds = new Set(projectsForKpis
      .filter(p => hasDirectionalAccess(user, p.directionId))
      .map(p => p.id)
    );

    return recentHistory.filter(h => h.projectId && accessibleProjectIds.has(h.projectId));
  }, [recentHistory, projectsForKpis, user]);

  if (isLoading) {
    return <KpisSkeleton />;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-4 items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Vue d'Ensemble</h2>
          <p className="text-muted-foreground">Bienvenue, {user.fullName}. Voici un aperçu global de l'activité.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="direction-filter" className="text-sm font-medium">Direction</label>
            <Select value={directionFilter} onValueChange={setDirectionFilter}>
              <SelectTrigger id="direction-filter" className="w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes</SelectItem>
                {accessibleDirections.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <DashboardKpis projects={filteredProjects} />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <ProjectsByStageChart projects={filteredProjects} />
        </div>
        <div className="lg:col-span-2">
          <ProjectsByDirectionChart projects={filteredProjects} />
        </div>
      </div>

      {!isUserAuditor(user) ? (
        <div className="grid gap-6 md:grid-cols-2">
          <RecentActivity history={filteredHistory} />
          <PendingActionsWidget />
        </div>
      ) : (
        <div className="grid gap-6">
          <PendingActionsWidget />
        </div>
      )}
    </div>
  );
}
