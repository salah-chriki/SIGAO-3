
'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMemo } from 'react';
import type { ProjectKpis, ProjectStage } from '@/lib/types';
import { Folder } from 'lucide-react';

interface ProjectsByStageChartProps {
    projects: ProjectKpis[];
}

export default function ProjectsByStageChart({ projects }: ProjectsByStageChartProps) {
    const projectsByStage = useMemo(() => {
        const counts: { [key in ProjectStage]?: number } = {};
        for (const project of projects) {
            counts[project.stage] = (counts[project.stage] || 0) + 1;
        }
        return Object.entries(counts).map(([name, value]) => ({ name, value }));
    }, [projects]);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Projets par Étape</CardTitle>
                <CardDescription>Distribution des projets à travers le cycle de vie.</CardDescription>
            </CardHeader>
            <CardContent>
                {projects.length > 0 ? (
                    <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={projectsByStage}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-45} textAnchor="end" height={60} />
                            <YAxis allowDecimals={false} />
                            <Tooltip />
                            <Bar dataKey="value" fill="hsl(var(--primary))" name="Projets" />
                        </BarChart>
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
