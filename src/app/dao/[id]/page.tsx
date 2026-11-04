'use client';

import { useProjectStore } from '@/stores/project-store';
import { StageProgress } from '@/components/shared/stage-progress';
import { DaoStatusStrip } from '@/app/dao/[id]/components/dao-status-strip';
import { DaoDetailSkeleton, DaoViewSkeleton } from '@/components/ui/loading-skeletons';
import { DAO_PAGE_FRAME } from '@/lib/page-frames';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { withAuth } from '@/hooks/withAuth';
import { PROJECT_STAGES } from '@/lib/types';
import type { Project, ProjectStage } from '@/lib/types';
import { resetFlagsForStage } from '@/lib/dev-stage-utils';
import { RefreshCw } from 'lucide-react';
import { isFlagOn } from '@/lib/feature-flags';
import type { User } from '@/lib/types';

// The page's frame in every state (loading, error, content), so nothing jumps when the dossier arrives
const PAGE_FRAME = DAO_PAGE_FRAME;

const AdminDaoView = dynamic(() => import('@/app/dao/[id]/components/admin-dao-view'), {
  loading: () => <DaoViewSkeleton />,
});
const StDaoView = dynamic(() => import('@/app/dao/[id]/components/st-dao-view'), {
  loading: () => <DaoViewSkeleton />,
});
const SmDaoView = dynamic(() => import('@/app/dao/[id]/components/sm-dao-view'), {
  loading: () => <DaoViewSkeleton />,
});
const CeDaoView = dynamic(() => import('@/app/dao/[id]/components/ce-dao-view'), {
  loading: () => <DaoViewSkeleton />,
});
const SbDaoView = dynamic(() => import('@/app/dao/[id]/components/sb-dao-view'), {
  loading: () => <DaoViewSkeleton />,
});
const SorDaoView = dynamic(() => import('@/app/dao/[id]/components/sor-dao-view'), {
  loading: () => <DaoViewSkeleton />,
});
const TpDaoView = dynamic(() => import('@/app/dao/[id]/components/tp-dao-view'), {
  loading: () => <DaoViewSkeleton />,
});

const DAO_LIST_PATH = '/daos';

/** The not-found, access-denied and failed states: a message, and a way back to the list */
function PageAlert({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={PAGE_FRAME}>
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="space-y-3">{children}</AlertDescription>
      </Alert>
      <Button asChild variant="outline">
        <Link href={DAO_LIST_PATH}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Retour aux appels d'offres
        </Link>
      </Button>
    </main>
  );
}

function NotFoundAlert() {
  return (
    <PageAlert title="Appel d'offres introuvable">
      <p>Cet appel d'offres n'existe pas ou a été supprimé.</p>
    </PageAlert>
  );
}

function LoadingPage() {
  return (
    <main className={PAGE_FRAME}>
      <DaoDetailSkeleton />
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
    return <NotFoundAlert />;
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
      <PageAlert title="Accès refusé">
        <p>Vous n'avez pas accès à cet appel d'offres.</p>
      </PageAlert>
    );
  }
  if (current.status === 404) {
    return <NotFoundAlert />;
  }
  return (
    <PageAlert title="Erreur">
      <p>L'appel d'offres n'a pas pu être chargé.</p>
      <Button variant="outline" size="sm" onClick={() => fetchProjectDetail(id)}>
        Réessayer
      </Button>
    </PageAlert>
  );
}

function DaoDetailsContent({ project: displayProject, user }: { project: Project; user: User | null }) {
  const router = useRouter();

  // Back to where the user came from inside SIGAO; opened from an email link or in a new tab, there is no such
  // page (history.back() would leave the app or do nothing), so go to the list instead
  const goBack = () => {
    const cameFromApp = document.referrer.startsWith(`${window.location.origin}/`);
    if (cameFromApp && window.history.length > 1) router.back();
    else router.push(DAO_LIST_PATH);
  };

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
    if (!user) return <DaoViewSkeleton />;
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

  // The DAO title is often the project name itself: show it only when it adds something
  const subtitle =
    displayProject.dao.title && displayProject.dao.title !== displayProject.name ? displayProject.dao.title : null;

  return (
    <main className={PAGE_FRAME}>
      <div className="space-y-4">
        <div className="flex items-start gap-3 md:gap-4">
          <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={goBack}>
            <ArrowLeft className="h-5 w-5" />
            <span className="sr-only">Retour</span>
          </Button>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              {/* Clamped on phones so the status and the action stay on the first screen; the full title is in `title` */}
              <h1
                className="min-w-0 flex-1 basis-full break-words font-headline text-2xl font-bold line-clamp-3 sm:basis-0 sm:line-clamp-none md:text-3xl lg:text-4xl"
                title={displayProject.name}
              >
                {displayProject.name}
              </h1>

              {/* Dev Only: Go Back Button */}
              {process.env.NODE_ENV === 'development' && (
                <Button
                  variant="destructive"
                  size="sm"
                  className="ml-auto flex shrink-0 items-center gap-2"
                  onClick={handleDevGoBack}
                  title="Mode Dev: Retourner à l'étape précédente"
                >
                  <RefreshCw className="h-4 w-4" />
                  Dev: Étape précédente
                </Button>
              )}
            </div>
            {(displayProject.dao.reference || subtitle) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {displayProject.dao.reference && (
                  <Badge variant="outline" className="font-mono text-sm">
                    {displayProject.dao.reference}
                  </Badge>
                )}
                {subtitle && (
                  <p className="min-w-0 break-words text-base text-muted-foreground md:text-lg">{subtitle}</p>
                )}
              </div>
            )}
          </div>
        </div>
        {user && <DaoStatusStrip project={displayProject} user={user} />}
      </div>
      {displayProject.stage && (
        <Card>
          <CardContent className="p-4 md:p-6">
            <StageProgress currentStage={displayProject.stage} history={displayProject.history ?? []} />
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
