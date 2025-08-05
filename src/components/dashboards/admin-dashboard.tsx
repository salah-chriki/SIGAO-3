
'use client';

import type { User } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDirectionStore } from '@/stores/direction-store';
import { Button } from '@/components/ui/button';
import { TransitionLink } from '@/components/shared/transition-link';
import { PlusCircle } from 'lucide-react';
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
const AlertsWidget = dynamic(() => import('@/components/admin/dashboard/alerts-widget').then(mod => mod.AlertsWidget), { loading: () => <ChartSkeleton />, ssr: false });
const ProjectsByStageChart = dynamic(() => import('@/components/admin/reports/projects-by-stage-chart'), { loading: () => <ChartSkeleton />, ssr: false });
const ProjectsByDirectionChart = dynamic(() => import('@/components/admin/reports/projects-by-direction-chart'), { loading: () => <ChartSkeleton />, ssr: false });
const PendingActionsWidget = dynamic(() => import('@/components/admin/dashboard/pending-actions-widget').then(mod => mod.PendingActionsWidget), { loading: () => <ChartSkeleton />, ssr: false });


interface AdminDashboardProps {
  user: User;
}

export default function AdminDashboard({ user }: AdminDashboardProps) {
  const { projects } = useProjectStore();
  const { directions } = useDirectionStore();
  const [directionFilter, setDirectionFilter] = useState('all');

  const filteredProjects = useMemo(() => {
    if (directionFilter === 'all') {
      return projects;
    }
    return projects.filter(p => p.directionId === directionFilter);
  }, [projects, directionFilter]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-4 items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight font-headline">Vue d'Ensemble</h2>
          <p className="text-muted-foreground">Bienvenue, {user.fullName}. Voici un aperçu global de l'activité.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="direction-filter" className="text-sm font-medium">Direction</label>
            <Select value={directionFilter} onValueChange={setDirectionFilter}>
              <SelectTrigger id="direction-filter" className="w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes</SelectItem>
                {directions.filter(d => d.id !== 'dir-admin').map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button asChild>
            <TransitionLink href="/dao/new"><PlusCircle className="mr-2 h-4 w-4" />Nouveau DAO</TransitionLink>
          </Button>
        </div>
      </div>

      <DashboardKpis projects={filteredProjects} />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-3">
          <ProjectsByStageChart projects={filteredProjects} />
          </div>
          <div className="lg:col-span-2">
          {directionFilter === 'all' ? (
              <ProjectsByDirectionChart projects={filteredProjects} />
          ) : (
              <AlertsWidget projects={filteredProjects} />
          )}
          </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
          <RecentActivity projects={filteredProjects} />
          <PendingActionsWidget projects={filteredProjects} />
      </div>

    </div>
  );
}
