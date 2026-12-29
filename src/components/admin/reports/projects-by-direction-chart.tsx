'use client';

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useMemo } from 'react';
import type { ProjectKpis } from '@/lib/types';
import { useDirectionStore } from '@/stores/direction-store';
import { Folder } from 'lucide-react';

interface ProjectsByDirectionChartProps {
  projects: ProjectKpis[];
}

const ROW_HEIGHT = 32;

/**
 * Dossiers per direction, as sorted bars: a pie with ten slices (or one) could not be read. Labels are the
 * directions' abbreviations, the full name is in the tooltip and the screen-reader list.
 */
export default function ProjectsByDirectionChart({ projects }: ProjectsByDirectionChartProps) {
  const { directions } = useDirectionStore();

  const data = useMemo(() => {
    const byId = new Map(directions.map(d => [d.id, d]));
    const counts = new Map<string, number>();
    for (const project of projects) {
      if (!project.directionId) continue;
      counts.set(project.directionId, (counts.get(project.directionId) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([id, value]) => {
        const direction = byId.get(id);
        return { name: direction?.abbreviation || direction?.name || 'Inconnue', fullName: direction?.name || 'Direction inconnue', value };
      })
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'fr'));
  }, [projects, directions]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dossiers par direction</CardTitle>
        <CardDescription>Nombre d’appels d’offres de chaque direction, du plus grand au plus petit.</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length > 0 ? (
          <>
            <ul className="sr-only">
              {data.map(d => (
                <li key={d.name}>
                  {d.fullName} : {d.value} dossier{d.value > 1 ? 's' : ''}
                </li>
              ))}
            </ul>
            <div aria-hidden="true">
              <ResponsiveContainer width="100%" height={data.length * ROW_HEIGHT + 24}>
                <BarChart data={data} layout="vertical" margin={{ left: 8, right: 32, top: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} interval={0} />
                  <Tooltip
                    formatter={(value: number) => [`${value}`, 'Dossiers']}
                    labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullName ?? _label}
                    cursor={{ fill: 'hsl(var(--muted))' }}
                  />
                  <Bar dataKey="value" fill="hsl(var(--chart-1))" name="Dossiers" isAnimationActive={false}>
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
