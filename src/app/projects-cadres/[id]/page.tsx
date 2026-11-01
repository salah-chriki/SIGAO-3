'use client';

import { useParams, useRouter } from 'next/navigation';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Building2, Calendar, FileText, ListChecks, Shapes, Handshake, CheckSquare } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Priority, ProjectStage } from '@/lib/types';
import { useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { TransitionLink } from '@/components/shared/transition-link';
import { DaoDocumentList } from '@/components/shared/dao-document-list';
import { Skeleton } from '@/components/ui/skeleton';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { formatDateTime } from '@/lib/formatDateTime';
import { useProjectsDataset } from '@/hooks/use-projects-dataset';

const stageColorMap: Record<ProjectStage, string> = {
  ELABORATION: 'bg-chart-1/20 text-chart-1 border-chart-1/40',
  VALIDATION_SM: 'bg-chart-1/20 text-chart-1 border-chart-1/40',
  VALIDATION_CE: 'bg-chart-1/20 text-chart-1 border-chart-1/40',
  VALIDATION_ESTIMATION_SB: 'bg-chart-1/20 text-chart-1 border-chart-1/40',
  READY_FOR_PUBLICATION: 'bg-chart-1/20 text-chart-1 border-chart-1/40',
  TENDERING: 'bg-chart-2/20 text-chart-2 border-chart-2/40',
  AWARDING: 'bg-chart-2/20 text-chart-2 border-chart-2/40',
  CONTRACTING: 'bg-chart-2/20 text-chart-2 border-chart-2/40',
  EXECUTION: 'bg-chart-3/20 text-chart-3 border-chart-3/40',
  RECEPTION: 'bg-chart-3/20 text-chart-3 border-chart-3/40',
  LIQUIDATION: 'bg-chart-4/20 text-chart-4 border-chart-4/40',
  CLOSED: 'bg-muted text-muted-foreground',
};

const priorityColor: Record<Priority, string> = {
  Élevée: 'bg-destructive/20 text-destructive border-destructive/30',
  Moyenne: 'bg-primary/20 text-primary border-primary/30',
  Faible: 'bg-secondary text-secondary-foreground border-border',
};

function ProjectCadreDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Skeleton className="h-10 w-10 shrink-0" />
        <div>
          <Skeleton className="h-10 w-80" />
          <Skeleton className="h-6 w-40 mt-1" />
        </div>
      </div>
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function ProjectCadreDetailPage() {
  useProjectsDataset();
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { projectMasters } = useProjectMasterStore();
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

  if (!projectMaster) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Projet non trouvé</AlertTitle>
        <AlertDescription>Le projet avec l'ID '{id}' n'a pas pu être trouvé.</AlertDescription>
      </Alert>
    );
  }

  const directionName = directionMap.get(projectMaster.directionId) || projectMaster.directionId;
  const divisionName = divisionMap.get(projectMaster.divisionId) || projectMaster.divisionId;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
          <span className="sr-only">Retour</span>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold font-headline">{projectMaster.title}</h1>
          <p className="text-lg text-muted-foreground font-mono">{projectMaster.identifier}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Détails du Projet Cadre</CardTitle>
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
              <Badge className={priorityColor[projectMaster.priority]}>{projectMaster.priority}</Badge>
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
          <CardTitle>Appels d'Offres Associés</CardTitle>
          <CardDescription>Liste des appels d’offres lancés dans le cadre de ce projet.</CardDescription>
        </CardHeader>
        <CardContent>
          {associatedProjects.length > 0 ? (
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
                      <TableCell className="font-mono text-xs">{p.dao.reference || '-'}</TableCell>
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
                          '-'
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge className={stageColorMap[p.stage]}>{STAGE_DISPLAY_NAMES[p.stage]}</Badge>
                      </TableCell>
                      <TableCell className="text-right">{p.dao.estimatedBudget.toLocaleString('fr-FR')}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12 border-2 border-dashed rounded-lg">
              <p className="text-muted-foreground">Aucun DAO n'est encore associé à ce projet.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default withAuth(ProjectCadreDetailPage, ['Admin', 'ST', 'Consultant']);
