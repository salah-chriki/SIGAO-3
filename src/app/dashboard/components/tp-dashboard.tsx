'use client';

import type { User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { ProjectCard } from '@/components/shared/project-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Landmark } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';

interface TpDashboardProps {
  user: User;
}

export default function TpDashboard({ user }: TpDashboardProps) {
  const { projects: allProjects } = useDashboardProjects();
  const projectsForPayment = allProjects.filter(
    p => p.payment?.status === 'En examen TP' && p.directionId === user.directionId
  );

  return (
    <section aria-labelledby="tp-payments" className="space-y-4">
      <div className="space-y-1">
        <h2 id="tp-payments" className="text-xl font-semibold tracking-tight">
          Dossiers de paiement à examiner
        </h2>
        <p className="text-muted-foreground">Examinez et approuvez les paiements finaux pour les marchés.</p>
      </div>
      {projectsForPayment.length > 0 ? (
        <>
          <Alert className="mb-4 bg-primary-subtle">
            <Landmark className="h-4 w-4" />
            <AlertTitle>Paiements en attente</AlertTitle>
            <AlertDescription>
              Il y a {projectsForPayment.length} dossier{projectsForPayment.length > 1 ? 's' : ''} de paiement en
              attente de votre approbation et signature.
            </AlertDescription>
          </Alert>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {projectsForPayment.map(project => (
              <ProjectCard key={project.id} project={project} highlight />
            ))}
          </div>
        </>
      ) : (
        <EmptyState title="Aucun dossier de paiement ne nécessite votre intervention pour le moment." />
      )}
    </section>
  );
}
