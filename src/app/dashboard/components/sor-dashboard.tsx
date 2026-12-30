'use client';

import type { User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { DashboardSectionSkeleton } from '@/components/ui/loading-skeletons';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import { ProjectCard } from '@/components/shared/project-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FileSearch } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';

interface SorDashboardProps {
  user: User;
}

export default function SorDashboard({ user }: SorDashboardProps) {
  const { projects: allProjects, loaded, error } = useDashboardProjects();
  const projectsForReview = allProjects.filter(
    p => p.payment?.status === 'En examen SOR' && p.directionId === user.directionId
  );
  const { visible, remaining, more } = useShowMore(projectsForReview, 8);

  // The inbox above reports a failed load; until the list is in, « aucun dossier » would be wrong
  if (error) return null;
  if (!loaded) return <DashboardSectionSkeleton variant="cards" />;

  return (
    <section aria-labelledby="sor-payments" className="space-y-4">
      <div className="space-y-1">
        <h2 id="sor-payments" className="text-xl font-semibold tracking-tight">
          Dossiers pour examen
        </h2>
        <p className="text-muted-foreground">
          Examinez et validez les dossiers de paiement soumis par le Service Marché.
        </p>
      </div>
      {projectsForReview.length > 0 ? (
        <>
          <Alert className="mb-4">
            <FileSearch className="h-4 w-4" />
            <AlertTitle>Dossiers en attente d’examen</AlertTitle>
            <AlertDescription>
              Vous avez {projectsForReview.length} dossier{projectsForReview.length > 1 ? 's' : ''} de paiement en
              attente de votre examen.
            </AlertDescription>
          </Alert>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map(project => (
              <ProjectCard key={project.id} project={project} highlight />
            ))}
          </div>
          <ShowMoreButton remaining={remaining} onClick={more} label="dossiers de paiement" />
        </>
      ) : (
        <EmptyState title="Il n’y a aucun dossier de paiement nécessitant un examen pour le moment." />
      )}
    </section>
  );
}
