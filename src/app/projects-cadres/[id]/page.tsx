'use client';

import { useParams } from 'next/navigation';
import { useProjectMaster } from '@/stores/project-master-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  FileQuestion,
  Building2,
  PlusCircle,
  Calendar,
  FileText,
  ListChecks,
  Shapes,
  Handshake,
  CheckSquare,
} from 'lucide-react';
import { EMPTY_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { OrgUnit } from '@/components/shared/org-unit';
import { useEffect, useMemo, useState } from 'react';
import {
  HolderCell,
  LaunchDate,
  LinkRow,
  Reference,
  WaitingCell,
  waitingOfSummary,
} from '@/components/shared/dao-table-cells';
import { getProjectsSummaryPage } from '@/lib/data';
import { transformAndValidateProjectSummaryArray, type ProjectSummary } from '@/models/project';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { TransitionLink } from '@/components/shared/transition-link';
import { RowChevronCell, RowChevronHead } from '@/components/shared/row-link';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import { LoadingGate } from '@/components/ui/loading-gate';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import {
  AssociatedDaosTableSkeleton,
  LoadingRegion,
  ProjectCadreDetailSkeleton,
} from '@/components/ui/loading-skeletons';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { formatDateTime } from '@/lib/formatDateTime';
import { formatAmount } from '@/lib/format-amount';
import { PriorityBadge, StageBadge } from '@/components/ui/status-badge';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError } from '@/components/shared/load-error';
import { PAGE_STACK } from '@/lib/page-frames';

/** Dossiers listed before « Afficher plus » */
const DAOS_SHOWN = 10;

function ProjectCadreDetailPage() {
  const params = useParams();
  const id = params.id as string;
  // this project only (it used to come from the list of every project, loaded on every page)
  const { projectMaster, failed: projectMasterFailed } = useProjectMaster(id);
  const { user } = useAuthStore();
  // This project's DAOs only, from the paged /daos list filtered by project (SIGAO-API projects/summary): the page
  // used to load every dossier of the user's scope to keep a handful (10 MB and 12 s for an Admin of 5,000)
  // the answer for one project and user: while the current one has none, the DAOs are loading
  const [loaded, setLoaded] = useState<{
    id: string;
    user: typeof user;
    projects: ProjectSummary[] | null;
    failed: boolean;
  } | null>(null);
  useEffect(() => {
    if (!id || !user) return;
    let live = true;
    getProjectsSummaryPage({ projectMaster: id, pageSize: 0 })
      .then(
        r => live && setLoaded({ id, user, projects: transformAndValidateProjectSummaryArray(r.items), failed: false })
      )
      .catch(() => live && setLoaded({ id, user, projects: null, failed: true }));
    return () => {
      live = false;
    };
  }, [id, user]);
  const current = loaded && loaded.id === id && loaded.user === user ? loaded : null;
  const associatedProjects = current?.projects ?? null;
  const projectsFailed = current?.failed ?? false;
  const projectsLoaded = associatedProjects !== null;
  const { visible: shownProjects, remaining, more } = useShowMore(associatedProjects ?? [], DAOS_SHOWN, id);
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  if (!id || !user) {
    return <ProjectCadreDetailSkeleton />;
  }

  const now = new Date();

  // until the project has arrived, "not found" would be a guess
  if (!projectMaster && !projectMasterFailed) {
    return <ProjectCadreDetailSkeleton />;
  }

  if (!projectMaster) {
    return (
      <div className={PAGE_STACK}>
        <PageHeader
          title="Projet introuvable"
          breadcrumbs={[{ label: 'Projets', href: '/projects-cadres' }, { label: 'Introuvable' }]}
        />
        {/* The message used to quote the technical identifier from the address and offered no way back */}
        <EmptyState
          icon={FileQuestion}
          title="Ce projet n’existe pas ou ne vous est pas accessible"
          description="Il a peut-être été supprimé, ou le lien est incomplet."
          action={
            <Button asChild>
              <TransitionLink href="/projects-cadres">
                <ArrowLeft aria-hidden="true" />
                Retour aux projets
              </TransitionLink>
            </Button>
          }
        />
      </div>
    );
  }

  const canCreateDao = user.role === 'ST' || user.role === 'Admin';
  const directionName = directionMap.get(projectMaster.directionId) || '—';
  const divisionName = divisionMap.get(projectMaster.divisionId) || '—';

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        back={{ href: '/projects-cadres', label: 'Retour aux projets' }}
        breadcrumbs={[
          { label: 'Projets', href: '/projects-cadres' },
          { label: projectMaster.title || 'Projet', icon: FileText },
        ]}
        title={projectMaster.title}
        titleAddon={
          <Badge variant="outline" className="max-w-full whitespace-normal break-words font-mono">
            {projectMaster.identifier}
          </Badge>
        }
        actions={
          canCreateDao ? (
            <Button asChild>
              <TransitionLink href={`/dao/new?projet=${encodeURIComponent(projectMaster.id)}`}>
                <PlusCircle aria-hidden="true" />
                Créer un DAO pour ce projet
              </TransitionLink>
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Détails du projet</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 text-sm sm:grid-cols-2 md:grid-cols-3 xl:flex xl:justify-between">
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <Building2 className="h-4 w-4" aria-hidden="true" /> Direction et division
              </p>
              <p>
                <OrgUnit direction={directionName} division={divisionName} />
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <ListChecks className="h-4 w-4" aria-hidden="true" /> Priorité
              </p>
              <PriorityBadge priority={projectMaster.priority} />
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <Calendar className="h-4 w-4" aria-hidden="true" /> Date prévue pour le lancement
              </p>
              <p>{formatDateTime(projectMaster.expectedLaunchDate, 'd MMMM yyyy', false)}</p>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <Shapes className="h-4 w-4" aria-hidden="true" /> Nature des travaux
              </p>
              <p>{projectMaster.nature}</p>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <Handshake className="h-4 w-4" aria-hidden="true" /> Mode de passation
              </p>
              <p>
                {projectMaster.passationMode === 'AO'
                  ? 'Appel d’offres (AO)'
                  : projectMaster.passationMode === 'BC'
                    ? 'Bon de commande (BC)'
                    : projectMaster.passationMode}
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <CheckSquare className="h-4 w-4" aria-hidden="true" /> Inscrit au PPM
              </p>
              <p>{projectMaster.isPpm ? 'Oui' : 'Non'}</p>
            </div>
          </div>
          {projectMaster.description?.trim() && (
            <div>
              <h3 className="text-sm font-medium text-muted-foreground">Description</h3>
              <p className="mt-1 whitespace-pre-line text-sm">{projectMaster.description}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Appels d’offres associés
            {projectsLoaded && !projectsFailed && (
              <span className="font-normal text-muted-foreground"> {associatedProjects!.length}</span>
            )}
          </CardTitle>
          <CardDescription>Les appels d’offres lancés dans le cadre de ce projet.</CardDescription>
        </CardHeader>
        <CardContent>
          {!projectsLoaded && !projectsFailed ? (
            <LoadingRegion label="Chargement des appels d’offres du projet">
              <AssociatedDaosTableSkeleton />
            </LoadingRegion>
          ) : projectsFailed ? (
            // A failed load used to read « Aucun DAO n’est encore associé », as if the project were empty
            <LoadError
              title="Les appels d’offres de ce projet n’ont pas pu être chargés"
              onRetry={() => window.location.reload()}
            />
          ) : associatedProjects && associatedProjects.length > 0 ? (
            // The /daos columns that matter within one project, in the same order and style: who the dossier waits
            // on and the planned launch included (the project and its direction are the page's own)
            <>
              <Table containerClassName="rounded-md border" scrollLabel="Appels d’offres associés">
                <TableHeader>
                  <TableRow>
                    <TableHead>Référence</TableHead>
                    <TableHead>Titre</TableHead>
                    <TableHead>Étape</TableHead>
                    <TableHead className="whitespace-nowrap">En attente de</TableHead>
                    <TableHead className="hidden whitespace-nowrap lg:table-cell">Lancement prévu</TableHead>
                    <TableHead className="hidden sm:table-cell">Documents</TableHead>
                    <TableHead numeric>Budget (MAD)</TableHead>
                    <RowChevronHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shownProjects.map(p => {
                    return (
                      // Clicks inside the documents dialog (a portal) are left alone by LinkRow
                      <LinkRow key={p.id} href={`/dao/${p.id}`}>
                        <TableCell className="min-w-28 max-w-44 text-muted-foreground">
                          <Reference value={p.dao.reference} />
                        </TableCell>
                        <TableCell className="min-w-48 max-w-md font-medium">
                          <TransitionLink href={`/dao/${p.id}`} className="line-clamp-2 hover:underline" title={p.name}>
                            {p.name}
                          </TransitionLink>
                        </TableCell>
                        <TableCell>
                          <StageBadge stage={p.stage} contracted={!!p.followUp?.contracted} />
                        </TableCell>
                        <TableCell className="min-w-28">
                          {p.followUp ? (
                            <HolderCell followUp={p.followUp} role={user.role} />
                          ) : (
                            <WaitingCell waiting={waitingOfSummary(p, user.role, now)} />
                          )}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <LaunchDate stage={p.stage} date={p.dao.expectedLaunchDate} />
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {p.dao.documentsCount > 0 ? (
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button variant="outline" size="sm" className="gap-2">
                                  <FileText aria-hidden="true" />
                                  {p.dao.documentsCount} {p.dao.documentsCount > 1 ? 'fichiers' : 'fichier'}
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-h-[85vh] overflow-y-auto">
                                <DialogHeader>
                                  <DialogTitle className="break-words [overflow-wrap:anywhere]">
                                    Documents de « {p.name} »
                                  </DialogTitle>
                                  <DialogDescription>
                                    Consultation seule. La lecture, l’examen et les modifications se font dans le
                                    dossier.
                                  </DialogDescription>
                                </DialogHeader>
                                {/* This DAO's documents: without them the list looked up the page's id, which is
                                  the project's, not a DAO's */}
                                <DaoDocumentList title={null} daoId={p.id} daoHref={`/dao/${p.id}`} />
                              </DialogContent>
                            </Dialog>
                          ) : (
                            EMPTY_CELL
                          )}
                        </TableCell>
                        <TableCell numeric className="font-semibold">
                          {formatAmount(p.dao.estimatedBudget ?? 0)}
                        </TableCell>
                        <RowChevronCell />
                      </LinkRow>
                    );
                  })}
                </TableBody>
              </Table>
              <ShowMoreButton remaining={remaining} onClick={more} label="appels d’offres du projet" />
            </>
          ) : (
            <EmptyState
              title="Aucun appel d’offres pour ce projet"
              description={
                canCreateDao ? 'Créez le premier avec le bouton « Créer un DAO pour ce projet ».' : undefined
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const AuthedProjectCadreDetailPage = withAuth(ProjectCadreDetailPage, ['Admin', 'ST', 'Consultant']);

export default function ProjectCadreDetailRoute() {
  return (
    <LoadingGate skeleton={<ProjectCadreDetailSkeleton />}>
      <AuthedProjectCadreDetailPage />
    </LoadingGate>
  );
}
