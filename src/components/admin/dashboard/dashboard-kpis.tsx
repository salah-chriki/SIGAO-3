'use client';

import type { ProjectKpis, ProjectStage } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FolderKanban, Banknote, Clock, AlertTriangle } from 'lucide-react';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { PROJECT_STAGES } from '@/lib/organization';

interface DashboardKpisProps {
  projects: ProjectKpis[];
}

const KpiCard = ({
  title,
  value,
  icon: Icon,
  description,
  color,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  description: string;
  color: 'primary' | 'accent' | 'warning' | 'destructive';
}) => {
  const colorClasses = {
    primary: 'text-primary border-l-primary',
    accent: 'text-emerald-500 border-l-emerald-500',
    warning: 'text-warning border-l-warning',
    destructive: 'text-destructive border-l-destructive',
  };

  return (
    <Card className={cn('border-l-4', colorClasses[color])}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className={cn('h-4 w-4 text-muted-foreground', colorClasses[color])} />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
};

export function DashboardKpis({ projects }: DashboardKpisProps) {
  const kpis = useMemo(() => {
    const totalBudget = projects.reduce((acc, p) => acc + p.estimatedBudget, 0);
    const projectsInProgress = projects.filter(p => p.stage !== PROJECT_STAGES.CLOSED).length;
    const needsAttention = projects.filter(
      p =>
        [
          PROJECT_STAGES.VALIDATION_SM,
          PROJECT_STAGES.VALIDATION_CE,
          PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
          PROJECT_STAGES.CONTRACTING,
          PROJECT_STAGES.RECEPTION as ProjectStage,
        ].includes(p.stage) ||
        (p.stage === PROJECT_STAGES.ELABORATION && p.revisionsCount > 0)
    ).length;

    return {
      totalProjects: projects.length,
      totalBudget: totalBudget.toLocaleString('fr-FR') + ' MAD',
      projectsInProgress,
      needsAttention,
    };
  }, [projects]);

  const kpiCards = [
    {
      title: 'Appels d’Offres Totaux',
      value: kpis.totalProjects,
      icon: FolderKanban,
      description: 'Nombre total de projets dans le système',
      color: 'primary' as const,
    },
    {
      title: 'Budget Total Engagé',
      value: kpis.totalBudget,
      icon: Banknote,
      description: 'Somme des budgets de tous les projets',
      color: 'accent' as const,
    },
    {
      title: 'Appels d’Offres en Cours',
      value: kpis.projectsInProgress,
      icon: Clock,
      description: `${projects.length - kpis.projectsInProgress} projets clôturés`,
      color: 'warning' as const,
    },
    {
      title: 'Actions Requises',
      value: kpis.needsAttention,
      icon: AlertTriangle,
      description: 'Projets en attente de validation/action',
      color: 'destructive' as const,
    },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {kpiCards.map((kpi, index) => (
        <KpiCard key={index} {...kpi} />
      ))}
    </div>
  );
}
