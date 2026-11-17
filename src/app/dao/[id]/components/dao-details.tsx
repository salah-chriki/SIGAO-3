import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PriorityBadge, YesNoBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { ArrowRight, FileText } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { Project, ProjectMaster, User } from '@/lib/types';
import { useProjectMaster } from '@/stores/project-master-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { formatDateTime } from '@/lib/formatDateTime';
import { LotsList } from './lots-list';
import { MarketsList } from './markets-list';
import { PROJECT_STAGES } from '@/lib/organization';
import { formatMAD } from '@/lib/format-amount';

interface DaoDetailsProps {
  project: Project;
  user: User;
  children?: React.ReactNode;
  /** Opens the « Documents » tab, where the pieces are: shown as one line at the end of the facts */
  onOpenDocuments?: () => void;
}

/** The « Dossier » tab: what was decided for this call for tenders. The pieces have their own « Documents » tab. */
export function DaoDetails({ project, children, onOpenDocuments }: DaoDetailsProps) {
  // read by id: the list of every project is no longer loaded on every page
  const { projectMaster, failed: projectMasterFailed } = useProjectMaster(project.projectMasterId);
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const projectDirection = directions.find(d => d.id === project.directionId);
  const projectDivision = divisions.find(d => d.id === project.divisionId);

  const projectDirectionName = projectDirection?.abbreviation || project.directionId;
  const projectDivisionName = projectDivision?.abbreviation || project.divisionId;

  const launchDate = project.dao.expectedLaunchDate
    ? formatDateTime(project.dao.expectedLaunchDate, 'd MMMM yyyy', false)
    : null;
  const notSet = <span className="font-normal text-muted-foreground">Non renseigné</span>;

  // The facts a reader looks for first, in the order they decide on them: how much, when, how, how urgent
  const keyFacts: { label: string; value: React.ReactNode }[] = [
    { label: 'Budget estimé', value: <span className="tabular-nums">{formatMAD(project.dao.estimatedBudget)}</span> },
    { label: 'Lancement prévu', value: launchDate ?? notSet },
    { label: 'Mode de passation', value: project.dao.passationMode || notSet },
    { label: 'Nature des travaux', value: project.dao.nature || notSet },
    { label: 'Priorité', value: project.dao.priority ? <PriorityBadge priority={project.dao.priority} /> : notSet },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Informations du dossier</CardTitle>
        <CardDescription>
          Ce qui a été arrêté pour cet appel d’offres : budget, calendrier, lots et marchés.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {keyFacts.map(fact => (
            <div key={fact.label} className="min-w-0 rounded-md border bg-muted-subtle p-3">
              <dt className="text-xs text-muted-foreground">{fact.label}</dt>
              <dd className="mt-1 break-words text-sm font-semibold">{fact.value}</dd>
            </div>
          ))}
        </dl>

        <dl className="grid gap-x-6 gap-y-4 text-sm md:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <dt className="text-muted-foreground">Direction › Division</dt>
            <dd>
              <span title={projectDirection?.name}>{projectDirectionName}</span>
              <span className="mx-1 text-muted-foreground" aria-hidden="true">
                ›
              </span>
              <span className="sr-only">, division </span>
              <span title={projectDivision?.name}>{projectDivisionName}</span>
            </dd>
          </div>
          <div className="min-w-0 space-y-1">
            <dt className="text-muted-foreground">Projet associé</dt>
            <dd className="min-w-0">
              {projectMaster ? (
                <Dialog>
                  <DialogTrigger asChild>
                    <Button
                      variant="link"
                      className="h-auto min-h-6 min-w-0 max-w-full justify-start p-0 text-left text-sm font-normal"
                      title={projectMaster.title}
                    >
                      <span className="block truncate">{projectMaster.title}</span>
                    </Button>
                  </DialogTrigger>
                  <ProjectMasterDialog
                    projectMaster={projectMaster}
                    directionName={projectDirectionName}
                    divisionName={projectDivisionName}
                  />
                </Dialog>
              ) : !project.projectMasterId ? (
                <span className="text-muted-foreground">Aucun</span>
              ) : projectMasterFailed ? (
                <span className="text-muted-foreground">Non disponible</span>
              ) : (
                <span className="text-muted-foreground" aria-label="Chargement">
                  …
                </span>
              )}
            </dd>
          </div>
          <div className="min-w-0 space-y-1 md:col-span-2">
            <dt className="text-muted-foreground">Description</dt>
            <dd className="max-w-prose whitespace-pre-line break-words">
              {project.dao.description?.trim() ? (
                project.dao.description
              ) : (
                <span className="text-muted-foreground">Aucune description</span>
              )}
            </dd>
          </div>
        </dl>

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

        {project.markets && project.markets.length > 0 && <MarketsList markets={project.markets} />}

        {onOpenDocuments && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted-subtle p-3 text-sm">
            <span className="flex items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              Les pièces du dossier sont dans l’onglet Documents.
            </span>
            <Button variant="link" size="sm" className="h-auto px-0" onClick={onOpenDocuments}>
              Voir les documents
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        )}

        {children}
      </CardContent>
    </Card>
  );
}

function ProjectMasterDialog({
  projectMaster,
  directionName,
  divisionName,
}: {
  projectMaster: ProjectMaster;
  directionName: string;
  divisionName: string;
}) {
  const rows: [string, React.ReactNode][] = [
    ['Direction', directionName],
    ['Division', divisionName],
    ['Priorité', <PriorityBadge key="p" priority={projectMaster.priority} />],
    ['Date prévue pour le lancement', formatDateTime(projectMaster.expectedLaunchDate, 'd MMMM yyyy', false) || '—'],
    ['Nature des travaux', projectMaster.nature || 'Non renseignée'],
    ['Mode de passation', projectMaster.passationMode || 'Non renseigné'],
    ['Projet PPM', <YesNoBadge key="ppm" value={!!projectMaster.isPpm} />],
  ];
  return (
    <DialogContent className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{projectMaster.title}</DialogTitle>
        <DialogDescription>Projet {projectMaster.identifier}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 text-sm">
        {projectMaster.description && (
          <p className="whitespace-pre-line text-muted-foreground">{projectMaster.description}</p>
        )}
        <dl className="grid grid-cols-2 gap-4">
          {rows.map(([label, value]) => (
            <div key={label} className="space-y-1">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </DialogContent>
  );
}
