'use client';

import { TransitionLink } from '@/components/shared/transition-link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Project } from '@/lib/types';
import { cn } from '@/lib/utils';
import { RowChevron } from './row-link';
import { Reference } from './dao-table-cells';
import { LifecycleTracker } from './lifecycle-tracker';
import { isContracted } from '@/lib/dao-follow-up';
import { Banknote, Calendar, UserCheck, Layers } from 'lucide-react';
import React, { useMemo } from 'react';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { rolesWaitedOn } from '@/lib/task-inbox';
import { getRoleFullName } from '@/lib/role-labels';
import { formatDateTime } from '@/lib/formatDateTime';
import { formatMAD } from '@/lib/format-amount';

interface ProjectCardProps {
  project: Project;
  highlight?: boolean;
  viewerId?: string;
}

export const ProjectCard = React.memo(function ProjectCard({ project, highlight = false, viewerId }: ProjectCardProps) {
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const directionAbbr = directionAbbrMap.get(project.directionId) || '—';
  const divisionAbbr = divisionAbbrMap.get(project.divisionId) || '—';

  // Who must act next: the same rules as the "Mes tâches" inbox, so the card and the inbox never disagree
  const waitingOn = useMemo(() => rolesWaitedOn(project), [project]);
  const title = project.dao?.title || project.name;

  return (
    <TransitionLink
      href={`/dao/${project.id}`}
      className="block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {/* The current stage sits next to the dossier’s identifying information. */}
      <Card
        interactive
        className={cn('group flex h-full flex-col', highlight && 'border-primary ring-2 ring-primary-border')}
      >
        <CardHeader className="flex-shrink-0">
          <span className="flex items-start justify-between gap-2 text-xs text-muted-foreground">
            {project.dao.reference ? <Reference value={project.dao.reference} /> : <span>Sans référence</span>}
            <RowChevron />
          </span>
          <CardTitle className="line-clamp-2" title={title}>
            {title}
          </CardTitle>
          <LifecycleTracker
            currentStage={project.stage!}
            history={project.history}
            variant="compact"
            contracted={isContracted(project)}
          />
          {project.initiatorName && project.initiatorId !== viewerId && (
            <CardDescription className="break-words">Initié par {project.initiatorName}</CardDescription>
          )}
        </CardHeader>
        <CardContent className="flex-grow flex flex-col justify-end min-h-0">
          <div className="space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Banknote className="h-4 w-4 shrink-0" />
                <span className="font-semibold text-foreground">{formatMAD(project.dao.estimatedBudget)}</span>
              </div>
              {project.dao.lots && project.dao.lots.length > 0 && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Layers className="h-4 w-4 shrink-0" />
                  <span className="font-semibold text-foreground">
                    {project.dao.lots.length === 1 ? 'Lot unique' : `${project.dao.lots.length} Lots`}
                  </span>
                </div>
              )}
              {project.dao.expectedLaunchDate && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Lancement prévu</span>
                  <span className="font-semibold text-foreground">
                    {formatDateTime(project.dao.expectedLaunchDate, 'd MMM yyyy', false)}
                  </span>
                </div>
              )}
            </div>
            {waitingOn.length > 0 && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <UserCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>
                  Action requise de :{' '}
                  <span className="font-semibold text-foreground">{waitingOn.map(getRoleFullName).join(', ')}</span>
                </span>
              </div>
            )}
          </div>
        </CardContent>
        <CardFooter>
          <Badge variant="secondary">
            {directionAbbr} · {divisionAbbr}
          </Badge>
        </CardFooter>
      </Card>
    </TransitionLink>
  );
});
