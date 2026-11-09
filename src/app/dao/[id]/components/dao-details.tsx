import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PriorityBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Project, User } from '@/lib/types';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { formatDateTime } from '@/lib/formatDateTime';
import { LotsList } from './lots-list';
import { MarketsList } from './markets-list';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import { PROJECT_STAGES } from '@/lib/organization';
import { formatMAD } from '@/lib/format-amount';

interface DaoDetailsProps {
  project: Project;
  user: User;
  canEditDocuments?: boolean;
  children?: React.ReactNode;
  onDocumentsChange?: (documents: import('@/lib/types').Document[]) => void;
}

export function DaoDetails({ project, user, canEditDocuments = false, children, onDocumentsChange }: DaoDetailsProps) {
  const { projectMasters } = useProjectMasterStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const projectMaster = projectMasters.find(pm => pm.id === project.projectMasterId);
  const projectDirection = directions.find(d => d.id === project.directionId);
  const projectDivision = divisions.find(d => d.id === project.divisionId);

  const projectDirectionName = projectDirection?.abbreviation || project.directionId;
  const projectDivisionName = projectDivision?.abbreviation || project.divisionId;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{project.name}</CardTitle>
        <CardDescription>Récapitulatif des informations de l’appel d’offres.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <div className="space-y-1">
            <p className="font-medium text-muted-foreground">Projet associé</p>
            {projectMaster ? (
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="link"
                    className="h-auto min-h-6 min-w-0 max-w-full justify-start p-0 text-left text-sm font-normal"
                    title={projectMaster.title}
                  >
                    <span className="truncate block">{projectMaster.title}</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-xl">
                  <DialogHeader>
                    <DialogTitle>{projectMaster.title}</DialogTitle>
                    <DialogDescription>Détails du projet : {projectMaster.identifier}</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4 text-sm">
                    <div className="space-y-1">
                      <p className="font-medium text-muted-foreground">Description</p>
                      <p className="text-muted-foreground">{projectMaster.description}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">Direction</p>
                        <p>{projectDirectionName}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">Division</p>
                        <p>{projectDivisionName}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">Priorité</p>
                        <p>
                          <PriorityBadge priority={projectMaster.priority} />
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">Date prévue pour le lancement</p>
                        <p>{formatDateTime(projectMaster.expectedLaunchDate, 'd MMMM yyyy', false)}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">Nature des travaux</p>
                        <p>{projectMaster.nature || 'Non défini'}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">Mode de passation</p>
                        <p>{projectMaster.passationMode || 'Non défini'}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">Projet PPM</p>
                        <p>
                          <Badge
                            className={
                              projectMaster.isPpm
                                ? 'bg-success-subtle text-success border-success-border'
                                : 'bg-muted text-muted-foreground border-border'
                            }
                          >
                            {projectMaster.isPpm ? 'Oui' : 'Non'}
                          </Badge>
                        </p>
                      </div>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            ) : (
              <p>N/A</p>
            )}
          </div>
          <div className="space-y-1">
            <p className="font-medium text-muted-foreground">Direction & Division</p>
            <p>
              {projectDirectionName} &gt; {projectDivisionName}
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-medium text-muted-foreground">Budget estimé</p>
            <p className="font-semibold">{formatMAD(project.dao.estimatedBudget)}</p>
          </div>
          {project.dao.expectedLaunchDate && (
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground">Date de lancement prévue</p>
              <p className="font-semibold">{formatDateTime(project.dao.expectedLaunchDate, 'd MMMM yyyy', false)}</p>
            </div>
          )}
          {project.dao.priority && (
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground">Priorité</p>
              <p className="font-semibold">
                <PriorityBadge priority={project.dao.priority} />
              </p>
            </div>
          )}
          {project.dao.nature && (
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground">Nature des travaux</p>
              <p className="font-semibold">{project.dao.nature}</p>
            </div>
          )}
          {project.dao.passationMode && (
            <div className="space-y-1">
              <p className="font-medium text-muted-foreground">Mode de passation</p>
              <p className="font-semibold">{project.dao.passationMode}</p>
            </div>
          )}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground">Description</h4>
            <p className="text-sm">{project.dao.description}</p>
          </div>
        </div>

        {/* Lots Section */}
        <LotsList
          lots={project.dao.lots}
          defaultCollapsed={
            project.stage === PROJECT_STAGES.CONTRACTING ||
            project.stage === PROJECT_STAGES.EXECUTION ||
            project.stage === PROJECT_STAGES.RECEPTION ||
            project.stage === PROJECT_STAGES.LIQUIDATION ||
            project.stage === PROJECT_STAGES.CLOSED
          }
        />

        {/* Markets Section */}
        {project.markets && project.markets.length > 0 && <MarketsList markets={project.markets} />}

        <EditableDaoDocuments
          project={project}
          user={user}
          canEdit={canEditDocuments}
          title="Documents de l’appel d’offres"
          onDocumentsChange={onDocumentsChange}
        />

        {children}
      </CardContent>
    </Card>
  );
}
