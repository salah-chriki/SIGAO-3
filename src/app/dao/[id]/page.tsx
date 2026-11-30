'use client';

import { useProjectStore } from '@/stores/project-store';
import { StageProgress } from '@/components/shared/stage-progress';
import { isContracted } from '@/lib/dao-follow-up';
import { DaoStatusStrip } from '@/app/dao/[id]/components/dao-status-strip';
import { JourneyProvider } from '@/components/shared/journey-context';
import { openHistoryAtStage } from '@/app/dao/[id]/components/dao-tabs';
import { hasUserPermission } from '@/lib/user-permissions';
import { DaoRouteSkeleton, DaoViewSkeleton, type DaoPanel } from '@/components/ui/loading-skeletons';
import { DAO_PAGE_FRAME } from '@/lib/page-frames';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { useDocumentTitle } from '@/hooks/use-document-title';
import Link from 'next/link';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { withAuth } from '@/hooks/withAuth';
import { PROJECT_STAGES } from '@/lib/types';
import type { Project, ProjectStage } from '@/lib/types';
import { resetFlagsForStage } from '@/lib/dev-stage-utils';
import { RefreshCw } from 'lucide-react';
import type { User } from '@/lib/types';

// The page's frame in every state (loading, error, content), so nothing jumps when the dossier arrives
const PAGE_FRAME = DAO_PAGE_FRAME;

/**
 * Each role's view is its own chunk (all seven in the page made it 146 kB heavier), loaded as soon as the user's role
 * is known, in parallel with the dossier, and shown without React.lazy: a lazy view drew its placeholder first, and
 * React holds a revealed placeholder for ~300 ms (its Suspense throttle), so the dossier appeared ~280 ms after its
 * data on every role.
 */
type RoleView = ComponentType<{ project: Project; user: User }>;
const VIEW_LOADERS: Record<string, () => Promise<{ default: RoleView }>> = {
  Admin: () => import('@/app/dao/[id]/components/admin-dao-view'),
  Consultant: () => import('@/app/dao/[id]/components/admin-dao-view'),
  ST: () => import('@/app/dao/[id]/components/st-dao-view'),
  SM: () => import('@/app/dao/[id]/components/sm-dao-view'),
  CE: () => import('@/app/dao/[id]/components/ce-dao-view'),
  SB: () => import('@/app/dao/[id]/components/sb-dao-view'),
  SOR: () => import('@/app/dao/[id]/components/sor-dao-view'),
  TP: () => import('@/app/dao/[id]/components/tp-dao-view'),
};
const loadedViews = new Map<string, RoleView>();
const loadingViews = new Map<string, Promise<RoleView>>();

function loadView(role: string): Promise<RoleView> {
  let request = loadingViews.get(role);
  if (!request) {
    request = VIEW_LOADERS[role]().then(m => {
      loadedViews.set(role, m.default);
      return m.default;
    });
    request.catch(() => loadingViews.delete(role)); // a failed chunk is asked again next time
    loadingViews.set(role, request);
  }
  return request;
}

/** The role's view once its chunk is there (null meanwhile); undefined for a role without a view. */
function useRoleView(role: string | undefined): RoleView | null | undefined {
  const known = !!role && role in VIEW_LOADERS;
  // a chunk already loaded is used at once; another is loaded, then kept for the role it was asked for
  const ready = known ? loadedViews.get(role!) : undefined;
  const [loaded, setLoaded] = useState<{ role: string; view: RoleView } | null>(null);
  useEffect(() => {
    if (!known || loadedViews.get(role!)) return;
    let live = true;
    loadView(role!).then(
      view => live && setLoaded({ role: role!, view }),
      () => {}
    );
    return () => {
      live = false;
    };
  }, [role, known]);
  if (!known) return undefined;
  return ready ?? (loaded?.role === role ? loaded.view : null);
}

/** The panel a role's view opens on, for the placeholders drawn before the view */
const panelFor = (role?: string): DaoPanel => (role === 'Admin' || role === 'Consultant' ? 'dossier' : 'action');

const DAO_LIST_PATH = '/daos';
/** Roles that have the "Appels d’offres" list (app/daos/page.tsx); the others work from their dashboard. */
const LIST_ROLES = ['Admin', 'ST', 'SM', 'Consultant'];

/** Where "back" leads for this user: the list when they have it, otherwise their dashboard (CE, SB, SOR, TP). */
function daoHome(role?: string) {
  return role && LIST_ROLES.includes(role)
    ? { href: DAO_LIST_PATH, label: 'Appels d’offres', backLabel: 'Retour aux appels d’offres' }
    : { href: '/dashboard', label: 'Tableau de bord', backLabel: 'Retour au tableau de bord' };
}

/** The not-found, access-denied and failed states: a message, and a way back to the list */
function PageAlert({ title, children }: { title: string; children: ReactNode }) {
  // The list is closed to some roles (CE, SB…): the button used to send them to "Accès non autorisé"
  const home = daoHome(useAuthStore(state => state.user?.role));
  useDocumentTitle(title);
  return (
    <main className={PAGE_FRAME}>
      {/* The page still has its h1 (screen-reader landmark) when it only shows an error */}
      <h1 className="sr-only">{title}</h1>
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="space-y-3">{children}</AlertDescription>
      </Alert>
      <Button asChild variant="outline">
        <Link href={home.href}>
          <ArrowLeft aria-hidden="true" />
          {home.backLabel}
        </Link>
      </Button>
    </main>
  );
}

function NotFoundAlert() {
  return (
    <PageAlert title="Appel d’offres introuvable">
      <p>Cet appel d’offres n’existe pas ou a été supprimé.</p>
    </PageAlert>
  );
}

// perf/adr/0002 step 3: only this project, from GET /projects/{id}/full (the same Project as its
// element of the full list). A project outside the user's scope answers 403, shown as "access denied".
function DaoDetailsPage() {
  const params = useParams();
  const id = params.id as string;

  const { user } = useAuthStore();
  const detail = useProjectStore(state => state.detail);
  const fetchProjectDetail = useProjectStore(state => state.fetchProjectDetail);
  useRoleView(user?.role); // the view's chunk loads while the dossier does

  useEffect(() => {
    if (user) {
      fetchProjectDetail(id);
    }
  }, [fetchProjectDetail, user, id]);

  const current = detail?.id === id ? detail : null;
  // The route's loading.tsx placeholder, with the panel this user's view opens on
  if (!user || !current) {
    return <DaoRouteSkeleton panel={panelFor(user?.role)} />;
  }
  if (current.project) {
    return <DaoDetailsContent project={current.project} user={user} />;
  }
  if (current.status === 403) {
    return (
      <PageAlert title="Accès refusé">
        <p>Vous n’avez pas accès à cet appel d’offres.</p>
      </PageAlert>
    );
  }
  if (current.status === 404) {
    return <NotFoundAlert />;
  }
  return (
    <PageAlert title="Chargement impossible">
      <p>
        L’appel d’offres n’a pas pu être chargé : le serveur n’a pas répondu ou la connexion a été interrompue. Aucune
        donnée n’a été modifiée. Vérifiez votre connexion, puis réessayez.
      </p>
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
    else router.push(home.href);
  };
  const home = daoHome(user?.role);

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
        alert(`Succès! Le projet a été reculé à l’étape: ${previousStage}`);
      } catch (e: any) {
        alert(`Erreur lors du recul de l’étape: ${e.message}`);
      }
    } else {
      alert('Ce projet est déjà à la première étape.');
    }
  };

  const RoleView = useRoleView(user?.role);
  const renderView = () => {
    if (!user) return <DaoViewSkeleton />;
    if (RoleView === undefined) return <div>Aucune vue disponible pour votre rôle.</div>;
    // Admin and Consultant open the dossier on its "Dossier" tab, every other role on "Action": the placeholder
    // draws the tab the view opens on
    if (RoleView === null)
      return (
        <DaoViewSkeleton
          panel={user.role === 'Admin' || user.role === 'Consultant' ? 'dossier' : undefined}
          immediate
        />
      );
    return <RoleView project={displayProject} user={user} />;
  };

  // The DAO title is often the project name itself: show it only when it adds something
  const subtitle =
    displayProject.dao.title && displayProject.dao.title !== displayProject.name ? displayProject.dao.title : null;

  return (
    // the journey (holders, waits, recorded moves) is fetched again with each new version of the dossier
    <JourneyProvider projectId={displayProject.id} version={displayProject.rowVersion}>
      <main className={PAGE_FRAME}>
        <div className="space-y-4">
          {/* Long DAO names are clamped to 3 lines (full name in the title attribute); the reference and the DAO title
            when it differs from the project name sit under it */}
          <PageHeader
            back={{ onClick: goBack }}
            breadcrumbs={[{ label: home.label, href: home.href }, { label: displayProject.dao.reference || 'Dossier' }]}
            documentTitle={[displayProject.dao.reference, displayProject.name].filter(Boolean).join(' – ')}
            title={displayProject.name}
            description={
              displayProject.dao.reference || subtitle ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {displayProject.dao.reference && (
                    <Badge variant="outline" className="font-mono">
                      {displayProject.dao.reference}
                    </Badge>
                  )}
                  {subtitle && <span className="min-w-0 break-words">{subtitle}</span>}
                </span>
              ) : undefined
            }
            actions={
              process.env.NODE_ENV === 'development' ? (
                // Dev only: never rendered in a production build
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleDevGoBack}
                  title="Mode dev : retourner à l’étape précédente"
                >
                  <RefreshCw aria-hidden="true" />
                  Dev : étape précédente
                </Button>
              ) : undefined
            }
          />
          {user && <DaoStatusStrip project={displayProject} user={user} />}
        </div>
        {displayProject.stage && (
          <Card>
            <CardContent>
              {/* folded to « Étapes du dossier · Étape 3 sur 8 … »: the strip above says where it is, the task comes
                  next; the full stage-by-stage view opens on demand */}
              <StageProgress
                collapsible
                contracted={isContracted(displayProject)}
                currentStage={displayProject.stage}
                history={displayProject.history ?? []}
                // Same rule as the role views' history tab: without it, the stages are not links
                onSelectStage={
                  user && (user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory'))
                    ? openHistoryAtStage
                    : undefined
                }
              />
            </CardContent>
          </Card>
        )}
        {renderView()}
      </main>
    </JourneyProvider>
  );
}

export default withAuth(DaoDetailsPage);
