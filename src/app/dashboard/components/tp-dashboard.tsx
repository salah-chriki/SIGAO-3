'use client';

import type { User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { ProjectCard } from '@/components/shared/project-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Landmark } from 'lucide-react';

interface TpDashboardProps {
  user: User;
}

export default function TpDashboard({ user }: TpDashboardProps) {
  const { projects: allProjects } = useDashboardProjects();
  const projectsForPayment = allProjects.filter(
    p => p.payment?.status === 'En examen TP' && p.directionId === user.directionId
  );

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold tracking-tight font-headline">Tableau de Bord (Trésorier Payeur)</h2>
        <p className="text-muted-foreground">Examinez et approuvez les paiements finaux pour les marchés.</p>
      </div>

      <section>
        <h3 className="text-2xl font-semibold tracking-tight font-headline mb-4">Dossiers de Paiement à Examiner</h3>
        {projectsForPayment.length > 0 ? (
          <>
            <Alert className="mb-6 bg-primary/5">
              <Landmark className="h-4 w-4" />
              <AlertTitle>Paiements en Attente</AlertTitle>
              <AlertDescription>
                Il y a {projectsForPayment.length} dossier(s) de paiement en attente de votre approbation et signature.
              </AlertDescription>
            </Alert>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {projectsForPayment.map(project => (
                <ProjectCard key={project.id} project={project} highlight />
              ))}
            </div>
          </>
        ) : (
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <p className="text-muted-foreground">
              Aucun dossier de paiement ne nécessite votre intervention pour le moment.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
