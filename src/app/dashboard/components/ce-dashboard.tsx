'use client';
import type { User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { ProjectCard } from '@/components/shared/project-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ListChecks } from 'lucide-react';
import { PROJECT_STAGES, CE_FULL_NAME } from '@/lib/organization';

interface CeDashboardProps {
  user: User;
}

export default function CeDashboard({ user }: CeDashboardProps) {
  const { projects: allProjects } = useDashboardProjects();
  const projectsForEvaluation = allProjects.filter(p => p.stage === PROJECT_STAGES.VALIDATION_CE);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold tracking-tight font-headline">
          Tableau de Bord d'Évaluation ({CE_FULL_NAME})
        </h2>
        <p className="text-muted-foreground">Examinez et validez les dossiers d'appel d'offres pour votre direction.</p>
      </div>

      <section>
        <h3 className="text-2xl font-semibold tracking-tight font-headline mb-4">
          Les appels d’Offres pour Évaluation
        </h3>
        {projectsForEvaluation.length > 0 ? (
          <>
            <Alert className="mb-6">
              <ListChecks className="h-4 w-4" />
              <AlertTitle>Évaluations en Attente</AlertTitle>
              <AlertDescription>
                Vous avez {projectsForEvaluation.length} appels d'offres en attente de votre évaluation. Veuillez
                cliquer sur un projet pour voir les détails et donner votre avis.
              </AlertDescription>
            </Alert>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {projectsForEvaluation.map(project => (
                <ProjectCard key={project.id} project={project} highlight />
              ))}
            </div>
          </>
        ) : (
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <p className="text-muted-foreground">Il n'y a aucun projet nécessitant une évaluation pour le moment.</p>
          </div>
        )}
      </section>
    </div>
  );
}
