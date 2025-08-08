
'use client';

import { Pie, PieChart, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMemo } from 'react';
import type { ProjectKpis } from '@/lib/types';
import { useDirectionStore } from '@/stores/direction-store';
import { Folder } from 'lucide-react';

const COLORS = ['#0ea5e9', '#14b8a6', '#f97316', '#a855f7', '#ec4899', '#6366f1'];

interface ProjectsByDirectionChartProps {
    projects: ProjectKpis[];
}

export default function ProjectsByDirectionChart({ projects }: ProjectsByDirectionChartProps) {
    const { directions } = useDirectionStore();
    const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.name])), [directions]);

    const projectsByDirection = useMemo(() => {
        const counts: { [key: string]: number } = {};
        for (const project of projects) {
            if (!project.directionId) continue;
            const directionName = directionMap.get(project.directionId) || project.directionId;
            counts[directionName] = (counts[directionName] || 0) + 1;
        }
        return Object.entries(counts).map(([name, value]) => ({ name, value }));
      }, [projects, directionMap]);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Projets par Direction</CardTitle>
                <CardDescription>Distribution des projets initiés par chaque direction.</CardDescription>
            </CardHeader>
            <CardContent>
                {projects.length > 0 ? (
                    <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                            <Pie data={projectsByDirection} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                                {projectsByDirection.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                            </Pie>
                            <Tooltip />
                        </PieChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground">
                        <Folder className="w-12 h-12 mb-4" />
                        <p className="font-medium">Aucun projet à afficher</p>
                        <p className="text-sm">Les données apparaîtront ici une fois que des projets seront créés.</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
