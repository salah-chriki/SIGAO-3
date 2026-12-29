'use client';

import { PHASES } from '@/lib/lifecycle-phases';
import type { ProjectKpis } from '@/lib/types';
import { MetricCard } from '@/components/shared/metric-card';
import { DottedChart } from '@/components/shared/dotted-chart';
import { AlertTriangle, Banknote, Gavel, Megaphone } from 'lucide-react';
import { useMemo } from 'react';
import { monthlyCounts } from '@/lib/monthly-counts';
import { PROJECT_STAGES } from '@/lib/organization';
import { formatMAD } from '@/lib/format-amount';
import { isLongWait, type InboxTask } from '@/lib/task-inbox';

interface DashboardKpisProps {
  projects: ProjectKpis[];
  /** The supervision inbox's tasks (same filter), so this figure and the list above always agree; null while loading */
  tasks: InboxTask[] | null;
}

/** Stages where the tender is out: published, being awarded or being contracted. */
// « En passation »: the tracker's Passation phase (lib/lifecycle-phases), the same stages as the /daos phase filter
const PASSATION: string[] = PHASES.find(phase => phase.filter?.value === 'PHASE_PASSATION')?.stages ?? [];

export function DashboardKpis({ projects, tasks }: DashboardKpisProps) {
  const kpis = useMemo(() => {
    const totalBudget = projects.reduce((acc, p) => acc + (p.estimatedBudget ?? 0), 0);
    const inElaboration = projects.filter(p => p.stage === PROJECT_STAGES.ELABORATION).length;
    const inPassation = projects.filter(p => PASSATION.includes(p.stage)).length;
    const contracting = projects.filter(p => p.stage === PROJECT_STAGES.CONTRACTING).length;
    const opened = monthlyCounts(
      projects.map(p => p.createdAt),
      new Date()
    );
    return { totalBudget, inElaboration, inPassation, contracting, opened };
  }, [projects]);

  const openedThisMonth = kpis.opened?.at(-1)?.value;
  const longWaits = tasks?.filter(isLongWait).length ?? 0;

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        title="Appels d’offres"
        value={projects.length}
        icon={Gavel}
        prominent
        // « en élaboration » is in the « Dossiers par étape » chart under the figures
        description={
          openedThisMonth === undefined
            ? `dont ${kpis.inElaboration} en élaboration`
            : `dont ${openedThisMonth} ouvert${openedThisMonth > 1 ? 's' : ''} ce mois-ci`
        }
      >
        {kpis.opened && <DottedChart data={kpis.opened} unit="dossier" />}
      </MetricCard>
      <MetricCard
        title="Budget estimé total"
        value={formatMAD(kpis.totalBudget)}
        icon={Banknote}
        description="Somme des estimations des appels d’offres"
      />
      <MetricCard
        title="En passation"
        value={kpis.inPassation}
        icon={Megaphone}
        description={`Publiés, en attribution ou en contractualisation (dont ${kpis.contracting} en contractualisation)`}
      />
      <MetricCard
        title="Actions en attente"
        value={tasks ? tasks.length : '…'}
        icon={AlertTriangle}
        alert={longWaits > 0}
        description={tasks ? `dont ${longWaits} en attente longue ou bloqué${longWaits > 1 ? 's' : ''}` : 'Chargement…'}
      />
    </div>
  );
}
