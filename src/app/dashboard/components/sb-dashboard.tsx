'use client';

import type { User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { ProjectCard } from '@/components/shared/project-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Banknote, FileCheck2 } from 'lucide-react';
import { PROJECT_STAGES } from '@/lib/organization';

interface SbDashboardProps {
  user: User;
}

export default function SbDashboard({ user }: SbDashboardProps) {
  const { projects: allProjects } = useDashboardProjects();
  // Projects with markets that have: holder signed, ST signed, market approved, but budget not yet approved
  const projectsForBudgetApproval = allProjects.filter(
    p =>
      p.stage === PROJECT_STAGES.CONTRACTING &&
      p.markets?.some(
        m =>
          m.contract?.signedByHolder &&
          m.contract?.signedByST &&
          m.contract?.marketApproved &&
          !m.contract?.budgetApproved
      )
  );

  // DAOs awaiting SB estimation validation (Préparation phase, after CE validation)
  const projectsForEstimation = allProjects.filter(p => p.stage === PROJECT_STAGES.VALIDATION_ESTIMATION_SB);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold tracking-tight font-headline">Tableau de Bord (Service Budget)</h2>
        <p className="text-muted-foreground">
          Validez l'estimation des appels d'offres et approuvez l'engagement budgétaire pour les marchés.
        </p>
      </div>

      <section>
        <h3 className="text-2xl font-semibold tracking-tight font-headline mb-4">
          Appels d'Offres pour Validation d'Estimation
        </h3>
        {projectsForEstimation.length > 0 ? (
          <>
            <Alert className="mb-6">
              <FileCheck2 className="h-4 w-4" />
              <AlertTitle>Estimations en Attente</AlertTitle>
              <AlertDescription>
                Vous avez {projectsForEstimation.length} appel(s) d'offres en attente de validation de l'estimation.
              </AlertDescription>
            </Alert>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {projectsForEstimation.map(project => (
                <ProjectCard key={project.id} project={project} highlight />
              ))}
            </div>
          </>
        ) : (
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <p className="text-muted-foreground">
              Aucun appel d'offres n'attend de validation d'estimation pour le moment.
            </p>
          </div>
        )}
      </section>

      <section>
        <h3 className="text-2xl font-semibold tracking-tight font-headline mb-4">Marchés pour Engagement Budgétaire</h3>
        {projectsForBudgetApproval.length > 0 ? (
          <>
            <Alert className="mb-6">
              <Banknote className="h-4 w-4" />
              <AlertTitle>Engagements en Attente</AlertTitle>
              <AlertDescription>
                Vous avez {projectsForBudgetApproval.length} marché(s) en attente de votre approbation budgétaire.
              </AlertDescription>
            </Alert>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {projectsForBudgetApproval.map(project => (
                <ProjectCard key={project.id} project={project} highlight />
              ))}
            </div>
          </>
        ) : (
          <div className="text-center py-12 border-2 border-dashed rounded-lg">
            <p className="text-muted-foreground">
              Il n'y a aucun marché nécessitant un engagement budgétaire pour le moment.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
