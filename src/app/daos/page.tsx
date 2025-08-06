
'use client';

import { useMemo } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { List } from 'lucide-react';
import { ProjectCard } from '@/components/shared/project-card';
import { withAuth } from '@/hooks/withAuth';
import { DashboardPageSkeleton } from '@/components/ui/loading-skeleton';

function DaosPage() {
    const { user } = useAuthStore();
    const { projects, _hydrated } = useProjectStore();

    const directionProjects = useMemo(() => {
        if (!user) return [];
        return projects.filter(p => p.directionId === user.directionId)
            .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    }, [projects, user]);

    if (!_hydrated || !user) {
        return <DashboardPageSkeleton />;
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center gap-4">
                    <List className="w-8 h-8 text-primary" />
                    <div>
                        <CardTitle>DAOs de la Direction</CardTitle>
                        <CardDescription>
                            Liste de tous les appels d'offres initiés par votre direction.
                        </CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                {directionProjects.length > 0 ? (
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {directionProjects.map(project => (
                            <ProjectCard key={project.id} project={project} />
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-16 border-2 border-dashed rounded-lg">
                        <h3 className="text-xl font-semibold">Aucun DAO trouvé</h3>
                        <p className="text-muted-foreground mt-2">Aucun appel d'offres n'a encore été créé pour cette direction.</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export default withAuth(DaosPage, ['ST']);
