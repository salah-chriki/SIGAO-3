'use client';

import { PHASES } from '@/lib/lifecycle-phases';
import type { ProjectKpis } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FolderKanban, Banknote, Gavel, AlertTriangle } from 'lucide-react';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { PROJECT_STAGES } from '@/lib/organization';
import { formatMAD } from '@/lib/format-amount';
import { isLongWait, type InboxTask } from '@/lib/task-inbox';

interface DashboardKpisProps {
  projects: ProjectKpis[];
  /** The supervision inbox's tasks (same filter), so this figure and the list above always agree; null while loading */
  tasks: InboxTask[] | null;
}

const KpiCard = ({
  title,
  value,
  icon: Icon,
  description,
  alert = false,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  description: string;
  alert?: boolean;
}) => (
  // Neutral by default: a figure is not good or bad news by itself. Only an alert gets a tone, on its icon.
  <Card>
    <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
      <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      <Icon
        className={cn('size-4 shrink-0', alert ? 'text-warning-text' : 'text-muted-foreground')}
        aria-hidden="true"
      />
    </CardHeader>
    <CardContent>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <p className="text-xs text-muted-foreground">{description}</p>
    </CardContent>
  </Card>
);

/** Stages where the tender is out: published, being awarded or being contracted. */
// « En passation »: the tracker's Passation phase (lib/lifecycle-phases), the same stages as the /daos phase filter
const PASSATION: string[] = PHASES.find(phase => phase.filter?.value === 'PHASE_PASSATION')?.stages ?? [];

export function DashboardKpis({ projects, tasks }: DashboardKpisProps) {
  const kpis = useMemo(() => {
    const totalBudget = projects.reduce((acc, p) => acc + (p.estimatedBudget ?? 0), 0);
    const inElaboration = projects.filter(p => p.stage === PROJECT_STAGES.ELABORATION).length;
    const inPassation = projects.filter(p => PASSATION.includes(p.stage)).length;
    const contracting = projects.filter(p => p.stage === PROJECT_STAGES.CONTRACTING).length;
    return { totalBudget, inElaboration, inPassation, contracting };
  }, [projects]);

  const longWaits = tasks?.filter(isLongWait).length ?? 0;

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        title="Appels d’offres"
        value={projects.length}
        icon={FolderKanban}
        description={`dont ${kpis.inElaboration} en élaboration`}
      />
      <KpiCard
        title="Budget estimé total"
        value={formatMAD(kpis.totalBudget)}
        icon={Banknote}
        description="Somme des estimations des appels d’offres"
      />
      <KpiCard
        title="En passation"
        value={kpis.inPassation}
        icon={Gavel}
        description={`Publiés, en attribution ou en contractualisation (dont ${kpis.contracting} en contractualisation)`}
      />
      <KpiCard
        title="Actions en attente"
        value={tasks ? tasks.length : '…'}
        icon={AlertTriangle}
        alert={longWaits > 0}
        description={tasks ? `dont ${longWaits} en attente longue ou bloqué${longWaits > 1 ? 's' : ''}` : 'Chargement…'}
      />
    </div>
  );
}
