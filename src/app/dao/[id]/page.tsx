'use client';

import { useProjectStore } from '@/stores/project-store';
import { LifecycleTracker } from '@/components/shared/lifecycle-tracker';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useParams, useRouter } from 'next/navigation';
import { hasUserPermission } from '@/lib/user-permissions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { withAuth } from '@/hooks/withAuth';
import { PROJECT_STAGES } from '@/lib/types';
import type { Project, ProjectStage } from '@/lib/types';
import { resetFlagsForStage } from '@/lib/dev-stage-utils';
import { RefreshCw } from 'lucide-react';
import { isFlagOn } from '@/lib/feature-flags';
import type { User } from '@/lib/types';

function DaoLoadingSkeleton() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-6 w-1/2" />
      </div>
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

const AdminDaoView = dynamic(() => import('@/app/dao/[id]/components/admin-dao-view'), {
  loading: () => <DaoLoadingSkeleton />,
});
const StDaoView = dynamic(() => import('@/app/dao/[id]/components/st-dao-view'), {
  loading: () => <DaoLoadingSkeleton />,
});
const SmDaoView = dynamic(() => import('@/app/dao/[id]/components/sm-dao-view'), {
  loading: () => <DaoLoadingSkeleton />,
});
const CeDaoView = dynamic(() => import('@/app/dao/[id]/components/ce-dao-view'), {
  loading: () => <DaoLoadingSkeleton />,
});
const SbDaoView = dynamic(() => import('@/app/dao/[id]/components/sb-dao-view'), {
  loading: () => <DaoLoadingSkeleton />,
});
const SorDaoView = dynamic(() => import('@/app/dao/[id]/components/sor-dao-view'), {
  loading: () => <DaoLoadingSkeleton />,
});
const TpDaoView = dynamic(() => import('@/app/dao/[id]/components/tp-dao-view'), {
  loading: () => <DaoLoadingSkeleton />,
});

function NotFoundAlert({ id }: { id: string }) {
  return (
    <main className="flex-1 space-y-8 p-4 md:p-8">
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Erreur</AlertTitle>
        <AlertDescription>Appel d'offres avec l'ID '{id}' non trouvé.</AlertDescription>
      </Alert>
    </main>
  );
}

function LoadingPage() {
  return (
    <main className="flex-1 space-y-8 p-4 md:p-8">
      <DaoLoadingSkeleton />
    </main>
  );
}

// Old path: the project is found in the full project list the page loads
function ListDaoDetailsPage() {
  const params = useParams();
  const id = params.id as string;

  const { user } = useAuthStore();
  const { projects, fetchProjects, _hydrated } = useProjectStore();

  useEffect(() => {
    if (user) {
      fetchProjects();
    }
  }, [fetchProjects, user]);

  const project = projects.find(p => p.id === id);

  // Cache the last known project so re-fetches don't unmount the view
  const cachedProjectRef = useRef<typeof project>(project);
  if (project) {
    cachedProjectRef.current = project;
  }
  const displayProject = project || cachedProjectRef.current;

  // Only show loading skeleton on initial load (never had data yet)
  const isInitialLoading = !user || (!_hydrated && !displayProject);

  if (isInitialLoading) {
    return <LoadingPage />;
  }

  if (!displayProject) {
    return <NotFoundAlert id={id} />;
  }

  return <DaoDetailsContent project={displayProject} user={user} />;
}

// perf/adr/0002 step 3 (PER_VIEW_DATA): only this project, from GET /projects/{id}/full (the same Project as its
// element of the full list). A project outside the user's scope answers 403, shown as "access denied".
function PerViewDaoDetailsPage() {
  const params = useParams();
  const id = params.id as string;

  const { user } = useAuthStore();
  const detail = useProjectStore(state => state.detail);
  const fetchProjectDetail = useProjectStore(state => state.fetchProjectDetail);

  useEffect(() => {
    if (user) {
      fetchProjectDetail(id);
    }
  }, [fetchProjectDetail, user, id]);

  const current = detail?.id === id ? detail : null;
  if (!user || !current) {
    return <LoadingPage />;
  }
  if (current.project) {
    return <DaoDetailsContent project={current.project} user={user} />;
  }
  if (current.status === 403) {
    return (
      <main className="flex-1 space-y-8 p-4 md:p-8">
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Accès refusé</AlertTitle>
          <AlertDescription>Vous n'avez pas accès à l'appel d'offres avec l'ID '{id}'.</AlertDescription>
        </Alert>
      </main>
    );
  }
  if (current.status === 404) {
    return <NotFoundAlert id={id} />;
  }
  return (
    <main className="flex-1 space-y-8 p-4 md:p-8">
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Erreur</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>L'appel d'offres n'a pas pu être chargé.</p>
          <Button variant="outline" size="sm" onClick={() => fetchProjectDetail(id)}>
            Réessayer
          </Button>
        </AlertDescription>
      </Alert>
    </main>
  );
}

function DaoDetailsContent({ project: displayProject, user }: { project: Project; user: User | null }) {
  const router = useRouter();

  const handleDevGoBack = async () => {
    if (!displayProject) return;
    const stagesArray = Object.values(PROJECT_STAGES);
    const currentStage = displayProject.stage as ProjectStage;
    const currentIndex = stagesArray.indexOf(currentStage);
    if (currentIndex > 0) {
      try {
        const previousStage = stagesArray[currentIndex - 1] as ProjectStage;
        const reset = resetFlagsForStage(displayProject, previousStage);

        // Full reverse: remove the history entries the abandoned stage recorded,
        // so the step-back leaves no trace (backend delete — history is otherwise
        // append-only). Dev-only endpoint, gated to Development on the server.
        await fetch(`/api/projects/${displayProject.id}/history?stage=${encodeURIComponent(currentStage)}`, {
          method: 'DELETE',
        });

        const updatedProject: Project = {
          ...reset,
          stage: previousStage,
          dao: {
            ...reset.dao,
            stage: previousStage,
          },
          // No history entries: the forward transition's records are deleted above,
          // and we don't want to record the revert itself for a clean full reverse.
          history: [],
        };
        await useProjectStore.getState().updateProject(updatedProject);
        alert(`Succès! Le projet a été reculé à l'étape: ${previousStage}`);
      } catch (e: any) {
        alert(`Erreur lors du recul de l'étape: ${e.message}`);
      }
    } else {
      alert('Ce projet est déjà à la première étape.');
    }
  };

  const renderView = () => {
    if (!user) return <DaoLoadingSkeleton />;
    switch (user.role) {
      case 'Admin':
      case 'Consultant':
        return <AdminDaoView project={displayProject} user={user} />;
      case 'ST':
        return <StDaoView project={displayProject} user={user} />;
      case 'SM':
        return <SmDaoView project={displayProject} user={user} />;
      case 'CE':
        return <CeDaoView project={displayProject} user={user} />;
      case 'SB':
        return <SbDaoView project={displayProject} user={user} />;
      case 'SOR':
        return <SorDaoView project={displayProject} user={user} />;
      case 'TP':
        return <TpDaoView project={displayProject} user={user} />;
      default:
        return <div>Aucune vue disponible pour votre rôle.</div>;
    }
  };

  return (
    <main className="flex-1 space-y-8 p-4 md:p-8">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
          <span className="sr-only">Retour</span>
        </Button>
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-4">
            <h1 className="text-3xl md:text-4xl font-bold font-headline">{displayProject.name}</h1>
            {displayProject.dao.reference && (
              <Badge variant="outline" className="text-base font-mono">
                {displayProject.dao.reference}
              </Badge>
            )}

            {/* Dev Only: Go Back Button */}
            {process.env.NODE_ENV === 'development' && (
              <Button
                variant="destructive"
                size="sm"
                className="ml-auto flex items-center gap-2"
                onClick={handleDevGoBack}
                title="Mode Dev: Retourner à l'étape précédente"
              >
                <RefreshCw className="h-4 w-4" />
                Dev: Étape précédente
              </Button>
            )}
          </div>
          <p className="text-lg text-muted-foreground">{displayProject.dao.title}</p>
        </div>
      </div>
      {displayProject.stage && (
        <Card className="shadow-lg">
          <CardContent className="p-4 md:p-6">
            <LifecycleTracker currentStage={displayProject.stage} history={displayProject.history} variant="full" />
          </CardContent>
        </Card>
      )}
      {renderView()}
    </main>
  );
}

function DaoDetailsPage() {
  return isFlagOn('PER_VIEW_DATA') ? <PerViewDaoDetailsPage /> : <ListDaoDetailsPage />;
}

export default withAuth(DaoDetailsPage);
