'use client';

import type { User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { ProjectCard } from '@/components/shared/project-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FileSearch } from 'lucide-react';

interface SorDashboardProps {
  user: User;
}

export default function SorDashboard({ user }: SorDashboardProps) {
  const { projects: allProjects } = useDashboardProjects();
  const projectsForReview = allProjects.filter(
    p => p.payment?.status === 'En examen SOR' && p.directionId === user.directionId
  );

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold tracking-tight font-headline">Tableau de Bord (Service Ordonnateur)</h2>
        <p className="text-muted-foreground">
          Examinez et validez les dossiers de paiement soumis par le Service Marché.
        </p>
      </div>

      <section>
        <h3 className="text-2xl font-semibold tracking-tight font-headline mb-4">Dossiers pour Examen</h3>
        {projectsForReview.length > 0 ? (
          <>
            <Alert className="mb-6">
              <FileSearch className="h-4 w-4" />
              <AlertTitle>Dossiers en Attente d'Examen</AlertTitle>
              <AlertDescription>
                Vous avez {projectsForReview.length} dossier(s) de paiement en attente de votre examen.
              </AlertDescription>
            </Alert>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {projectsForReview.map(project => (
                <ProjectCard key={project.id} project={project} highlight />
              ))}
            </div>
          </>
        ) : (
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <p className="text-muted-foreground">
              Il n'y a aucun dossier de paiement nécessitant un examen pour le moment.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
