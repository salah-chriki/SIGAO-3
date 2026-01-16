'use client';

import type { User } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { ProjectCard } from '@/components/shared/project-card';
import { Button } from '@/components/ui/button';
import { AlertCircle, Edit, List, PlusCircle } from 'lucide-react';
import { TransitionLink } from '@/components/shared/transition-link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMemo } from 'react';
import { PROJECT_STAGES } from '@/lib/organization';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { DashboardSkeleton } from '@/components/ui/loading-skeletons/dashboard-skeleton';


interface StDashboardProps {
  user: User;
}

export default function StDashboard({ user }: StDashboardProps) {
  const hasHydrated = useHasHydrated();
  const allProjects = useProjectStore((state) => state.projects);
  
  const myProjects = useMemo(() => 
    allProjects.filter(p => p.initiatorId === user.id), 
  [allProjects, user.id]);

  const actionsRequis = useMemo(() => myProjects.filter(p => {
    // Case 1: Returned for revision
    if (p.stage === PROJECT_STAGES.ELABORATION && p.dao.revisions && p.dao.revisions.length > 0) return true;
    
    // Case 2: Waiting for technical signature
    if (p.stage === PROJECT_STAGES.CONTRACTING && p.contract && !p.contract.signedByST) return true;

    // Case 3: ST to initiate reception
    if (p.stage === PROJECT_STAGES.EXECUTION && p.execution?.status === 'En cours') return true;

    // Case 4: Waiting for reception actions
    if (p.stage === PROJECT_STAGES.RECEPTION && (!p.execution?.receptionCommission || !p.execution?.receptionReport)) return true;

    // Case 5: Waiting for invoice certification
    if (p.stage === PROJECT_STAGES.LIQUIDATION && p.execution?.invoice?.url && !p.execution.invoice.isCertified) return true;
    
    // Case 6: Payment rejected by SOR or TP
    if (p.stage === PROJECT_STAGES.LIQUIDATION && (p.payment?.status === 'Rejeté par SOR' || p.payment?.status === 'Rejeté par TP') && p.payment?.correctionsSubmitted === false) return true;

    // Case 7: Waiting for final reception after payment
    if (p.stage === PROJECT_STAGES.LIQUIDATION && p.payment?.status === 'Payé' && !p.execution?.finalReceptionDate) return true;

    return false;
  }), [myProjects]);
  
  const brouillons = useMemo(() => 
    myProjects.filter(p => 
      p.stage === PROJECT_STAGES.ELABORATION && 
      (!p.dao.revisions || p.dao.revisions.length === 0)
    ), [myProjects]);

  const enCours = useMemo(() => {
    const handledIds = new Set([
        ...actionsRequis.map(p => p.id),
        ...brouillons.map(p => p.id)
    ]);
    return myProjects.filter(p => p.stage !== PROJECT_STAGES.CLOSED && !handledIds.has(p.id));
  }, [myProjects, actionsRequis, brouillons]);

  if (!hasHydrated) {
    return <DashboardSkeleton sections={3} />;
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Mon Tableau de Bord (Service Technique)</h2>
          <p className="text-muted-foreground">Bonjour, {user.fullName}. Visualisez vos actions requises et gérez vos appels d'offres.</p>
        </div>
        {user.projectAccesses && user.projectAccesses.length > 0 && (
          <Button asChild>
            <TransitionLink href="/dao/new"><PlusCircle className="mr-2 h-4 w-4" />Créer un DAO</TransitionLink>
          </Button>
        )}
      </div>

      <section>
        <div className="flex items-center gap-4 mb-4">
            <AlertCircle className="w-8 h-8 text-destructive" />
            <h3 className="text-2xl font-semibold tracking-tight">Actions Requises ({actionsRequis.length})</h3>
        </div>
        <Card>
            <CardHeader>
                <CardTitle>Les appels d’offres nécessitant votre intervention</CardTitle>
                <CardDescription>Ces projets sont en attente d'une action de votre part pour progresser.</CardDescription>
            </CardHeader>
            <CardContent>
                {actionsRequis.length > 0 ? (
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {actionsRequis.map(project => (
                            <ProjectCard key={project.id} project={project} highlight />
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-16 border-2 border-dashed rounded-lg bg-muted/20">
                         <h3 className="text-xl font-semibold">Aucune action requise</h3>
                        <p className="text-muted-foreground mt-2">Aucun appel d'offres ne nécessite votre action pour le moment.</p>
                    </div>
                )}
            </CardContent>
        </Card>
      </section>

      <section>
        <div className="flex items-center gap-4 mb-4">
            <Edit className="w-8 h-8 text-primary" />
            <h3 className="text-2xl font-semibold tracking-tight">Mes Brouillons ({brouillons.length})</h3>
        </div>
         <Card>
            <CardHeader>
                <CardTitle>Brouillons d'appels d’offres</CardTitle>
                <CardDescription>Ces appels d’offres sont en cours de création et n'ont pas encore été soumis pour validation.</CardDescription>
            </CardHeader>
            <CardContent>
                {brouillons.length > 0 ? (
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {brouillons.map(project => (
                            <ProjectCard key={project.id} project={project} />
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-16 border-2 border-dashed rounded-lg bg-muted/20">
                        <h3 className="text-xl font-semibold">Aucun brouillon en cours</h3>
                        <p className="text-muted-foreground mt-2">Vous n'avez aucun brouillon en cours. Commencez par en créer un.</p>
                    </div>
                )}
            </CardContent>
         </Card>
      </section>
      
      <section>
        <div className="flex items-center gap-4 mb-4">
            <List className="w-8 h-8 text-primary" />
            <h3 className="text-2xl font-semibold tracking-tight">Mes Projets en Suivi ({enCours.length})</h3>
        </div>
         <Card>
            <CardHeader>
                <CardTitle>Projets en cours de traitement</CardTitle>
                <CardDescription>Ces projets sont en cours et suivis par d'autres services. Aucune action n'est requise de votre part pour le moment.</CardDescription>
            </CardHeader>
            <CardContent>
                {enCours.length > 0 ? (
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {enCours.map(project => (
                            <ProjectCard key={project.id} project={project} />
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-16 border-2 border-dashed rounded-lg bg-muted/20">
                        <h3 className="text-xl font-semibold">Aucun projet en suivi</h3>
                        <p className="text-muted-foreground mt-2">Aucun de vos projets n'est actuellement en cours de traitement par d'autres services.</p>
                    </div>
                )}
            </CardContent>
         </Card>
      </section>

    </div>
  );
}