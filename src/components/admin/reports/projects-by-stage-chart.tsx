'use client';

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useMemo } from 'react';
import type { ProjectKpis, ProjectStage } from '@/lib/types';
import { PROJECT_STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { Folder } from 'lucide-react';

interface ProjectsByStageChartProps {
  projects: ProjectKpis[];
}

/** The app's workflow, in order, up to contractualisation. Later stages are counted only when a dossier is there. */
const WORKFLOW: ProjectStage[] = [
  PROJECT_STAGES.ELABORATION,
  PROJECT_STAGES.VALIDATION_SM,
  PROJECT_STAGES.VALIDATION_CE,
  PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
  PROJECT_STAGES.READY_FOR_PUBLICATION,
  PROJECT_STAGES.TENDERING,
  PROJECT_STAGES.AWARDING,
  PROJECT_STAGES.CONTRACTING,
];

const ROW_HEIGHT = 32;

export default function ProjectsByStageChart({ projects }: ProjectsByStageChartProps) {
  const data = useMemo(() => {
    const counts = new Map<string, number>();
    for (const project of projects) counts.set(project.stage, (counts.get(project.stage) ?? 0) + 1);
    const later = [...counts.keys()].filter(stage => !WORKFLOW.includes(stage as ProjectStage)) as ProjectStage[];
    // Every workflow stage, even at zero: an empty step is information too
    return [...WORKFLOW, ...later].map(stage => ({
      name: STAGE_DISPLAY_NAMES[stage] ?? stage,
      value: counts.get(stage) ?? 0,
    }));
  }, [projects]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dossiers par étape</CardTitle>
        <CardDescription>Où en sont les appels d’offres, dans l’ordre du circuit.</CardDescription>
      </CardHeader>
      <CardContent>
        {projects.length > 0 ? (
          <>
            {/* The chart is a picture for sighted users; screen readers get the same figures as a list */}
            <ul className="sr-only">
              {data.map(d => (
                <li key={d.name}>
                  {d.name} : {d.value} dossier{d.value > 1 ? 's' : ''}
                </li>
              ))}
            </ul>
            <div aria-hidden="true">
              <ResponsiveContainer width="100%" height={data.length * ROW_HEIGHT + 24}>
                <BarChart data={data} layout="vertical" margin={{ left: 8, right: 32, top: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 12 }} interval={0} />
                  <Tooltip formatter={(value: number) => [`${value}`, 'Dossiers']} cursor={{ fill: 'hsl(var(--muted))' }} />
                  <Bar dataKey="value" fill="hsl(var(--primary))" name="Dossiers" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                    <LabelList dataKey="value" position="right" className="fill-foreground" fontSize={12} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        ) : (
          <EmptyState
            icon={Folder}
            title="Aucun dossier à afficher"
            description="Les données apparaîtront ici une fois que des appels d’offres seront créés."
          />
        )}
      </CardContent>
    </Card>
  );
}
