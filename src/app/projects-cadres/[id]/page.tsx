'use client';

import { useParams, useRouter } from 'next/navigation';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Building2, PlusCircle, Calendar, FileText, ListChecks, Shapes, Handshake, CheckSquare } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Priority, ProjectStage } from '@/lib/types';
import { useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { TransitionLink } from '@/components/shared/transition-link';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { AssociatedDaosTableSkeleton, LoadingRegion, ProjectCadreDetailSkeleton } from '@/components/ui/loading-skeletons';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { formatDateTime } from '@/lib/formatDateTime';
import { useProjectsDataset } from '@/hooks/use-projects-dataset';
import { formatAmount } from '@/lib/format-amount';
import { PriorityBadge, StageBadge } from '@/components/ui/status-badge';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';

function ProjectCadreDetailPage() {
  const { loaded: projectsLoaded, failed: projectsFailed } = useProjectsDataset();
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { projectMasters, _hydrated: projectMastersLoaded, _loading: projectMastersLoading } = useProjectMasterStore();
  const { projects } = useProjectStore();
  const { user, allUsers } = useAuthStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const userMap = useMemo(() => new Map(allUsers.map(u => [u.id, u])), [allUsers]);
  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  if (!id || !user) {
    return <ProjectCadreDetailSkeleton />;
  }

  const projectMaster = projectMasters.find(pm => pm.id === id);
  const associatedProjects = projects.filter(p => p.projectMasterId === id);

  // The projects are loaded at session start: until they are, "not found" would be a guess
  if (!projectMaster && !projectMastersLoaded && projectMastersLoading) {
    return <ProjectCadreDetailSkeleton />;
  }

  if (!projectMaster) {
    return (
      <div className="space-y-4">
        <h1 className="sr-only">Projet introuvable</h1>
        <Alert variant="destructive">
          <AlertTitle>Projet introuvable</AlertTitle>
          <AlertDescription>Le projet « {id} » n’existe pas ou n’est pas accessible.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const directionName = directionMap.get(projectMaster.directionId) || projectMaster.directionId;
  const divisionName = divisionMap.get(projectMaster.divisionId) || projectMaster.divisionId;

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ onClick: () => router.back() }}
        title={projectMaster.title}
        description={<span className="font-mono text-sm">{projectMaster.identifier}</span>}
        actions={
          user.role === 'ST' || user.role === 'Admin' ? (
            <Button asChild>
              <TransitionLink href={`/dao/new?projet=${encodeURIComponent(projectMaster.id)}`}>
                <PlusCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                Créer un DAO pour ce projet
              </TransitionLink>
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Détails du projet-cadre</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <Building2 className="h-4 w-4" /> Direction & Division
              </p>
              <p>
                {directionName} &gt; {divisionName}
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <ListChecks className="h-4 w-4" /> Priorité
              </p>
              <PriorityBadge priority={projectMaster.priority} />
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <Calendar className="h-4 w-4" /> Date prévue pour le lancement
              </p>
              <p>{formatDateTime(projectMaster.expectedLaunchDate, 'd MMMM yyyy', false)}</p>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <Shapes className="h-4 w-4" /> Nature des travaux
              </p>
              <p>{projectMaster.nature}</p>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <Handshake className="h-4 w-4" /> Mode de passation
              </p>
              <p>{projectMaster.passationMode}</p>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground flex items-center gap-2">
                <CheckSquare className="h-4 w-4" /> Projet PPM
              </p>
              <p>{projectMaster.isPpm ? 'Oui' : 'Non'}</p>
            </div>
          </div>
          <div>
            <h4 className="font-medium text-muted-foreground">Description</h4>
            <p className="text-sm mt-1">{projectMaster.description}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appels d’Offres associés</CardTitle>
          <CardDescription>Liste des appels d’offres lancés dans le cadre de ce projet.</CardDescription>
        </CardHeader>
        <CardContent>
          {!projectsLoaded && !projectsFailed ? (
            <LoadingRegion label="Chargement des appels d’offres du projet">
              <AssociatedDaosTableSkeleton />
            </LoadingRegion>
          ) : associatedProjects.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Référence</TableHead>
                  <TableHead>Titre</TableHead>
                  <TableHead>Initiateur</TableHead>
                  <TableHead>Documents</TableHead>
                  <TableHead>Étape</TableHead>
                  <TableHead className="text-right">Budget (MAD)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {associatedProjects.map(p => {
                  const initiator = userMap.get(p.initiatorId);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs">{p.dao.reference || '—'}</TableCell>
                      <TableCell>
                        <TransitionLink href={`/dao/${p.id}`} className="font-medium hover:underline">
                          {p.name}
                        </TransitionLink>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span>{p.initiatorName}</span>
                          {initiator && (
                            <Badge variant="outline" className="w-fit mt-1">
                              {initiator.role}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {p.dao.documents && p.dao.documents.length > 0 ? (
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="outline" size="sm" className="gap-2">
                                <FileText className="h-4 w-4" />
                                {p.dao.documents.length} fichier(s)
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>Documents pour: {p.name}</DialogTitle>
                              </DialogHeader>
                              <DaoDocumentList />
                            </DialogContent>
                          </Dialog>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>
                        <StageBadge stage={p.stage} />
                      </TableCell>
                      <TableCell className="text-right">{formatAmount(p.dao.estimatedBudget ?? 0)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState title="Aucun DAO n’est encore associé à ce projet." />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default withAuth(ProjectCadreDetailPage, ['Admin', 'ST', 'Consultant']);
