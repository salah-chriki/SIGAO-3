'use client';

import { TransitionLink } from '@/components/shared/transition-link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Project, User, UserRole } from '@/lib/types';
import { cn } from '@/lib/utils';
import { LifecycleTracker } from './lifecycle-tracker';
import { Banknote, Calendar, UserCheck, Layers } from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import React, { useMemo } from 'react';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { stageVariantMap, PROJECT_STAGES } from '@/lib/organization';
import { useAuthStore } from '@/stores/auth-store';
import { formatDateTime } from '@/lib/formatDateTime';

interface ProjectCardProps {
  project: Project;
  highlight?: boolean;
}

export const ProjectCard = React.memo(function ProjectCard({ project, highlight = false }: ProjectCardProps) {
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const { allUsers } = useAuthStore();
  const userMap = useMemo(() => new Map(allUsers.map(u => [u.id, u])), [allUsers]);

  const directionAbbrMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionAbbrMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const directionAbbr = directionAbbrMap.get(project.directionId) || project.directionId;
  const divisionAbbr = divisionAbbrMap.get(project.divisionId) || project.divisionId;

  const responsibleRole = useMemo(() => {
    let responsibleRole: UserRole | undefined;
    switch (project.stage) {
      case PROJECT_STAGES.VALIDATION_SM:
        responsibleRole = 'SM';
        break;
      case PROJECT_STAGES.VALIDATION_CE:
        responsibleRole = 'CE';
        break;
      case PROJECT_STAGES.VALIDATION_ESTIMATION_SB:
        responsibleRole = 'SB';
        break;
      case PROJECT_STAGES.CONTRACTING:
        // Check markets for pending actions
        const pendingST = project.markets?.some(m => m.stage === PROJECT_STAGES.CONTRACTING && !m.contract?.signedByST);
        const pendingSB = project.markets?.some(
          m => m.stage === PROJECT_STAGES.CONTRACTING && m.contract?.signedByST && !m.contract?.budgetApproved
        );
        if (pendingST) responsibleRole = 'ST';
        else if (pendingSB) responsibleRole = 'SB';
        else responsibleRole = 'SM';
        break;
      case PROJECT_STAGES.RECEPTION:
        if (
          project.execution?.status === 'En attente de réception' ||
          (project.execution?.receptionCommission && !project.execution?.receptionReport)
        ) {
          responsibleRole = 'ST';
        }
        break;
      case PROJECT_STAGES.LIQUIDATION:
        if (project.payment?.status === 'En examen SOR') responsibleRole = 'SOR';
        else if (project.payment?.status === 'En examen TP') responsibleRole = 'TP';
        else responsibleRole = 'SM';
        break;
      default:
        return null;
    }

    return responsibleRole;
  }, [project, allUsers, userMap]);

  const variant = stageVariantMap[project.stage!] || 'secondary';
  const borderColorClass = {
    default: 'border-t-primary',
    secondary: 'border-t-secondary',
    destructive: 'border-t-destructive',
    warning: 'border-t-warning',
    success: 'border-t-green-500',
    accent: 'border-t-accent',
    outline: 'border-t-border',
  }[variant];

  return (
    <TransitionLink href={`/dao/${project.id}`} className="block h-full">
      <Card
        className={cn(
          'hover:shadow-xl transition-all duration-300 h-full flex flex-col shadow-md group border-t-4',
          borderColorClass,
          highlight && 'border-2 ring-4 ring-accent/20'
        )}
      >
        <CardHeader className="flex-shrink-0">
          {project.dao.reference && (
            <p className="text-xs font-mono text-muted-foreground break-words">{project.dao.reference}</p>
          )}
          <CardTitle
            className="font-headline text-lg leading-tight break-words truncate max-w-full block"
            title={project.name}
          >
            {project.name}
          </CardTitle>
          <CardDescription className="break-words">Initié par : {project.initiatorName}</CardDescription>
        </CardHeader>
        <CardContent className="flex-grow flex flex-col justify-end min-h-0">
          <div className="space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Banknote className="h-4 w-4 shrink-0" />
                <span className="font-semibold text-foreground">
                  {project.dao.estimatedBudget?.toLocaleString('fr-FR')} MAD
                </span>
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
                  <Calendar className="h-4 w-4 shrink-0" />
                  <span className="font-semibold text-foreground">
                    {formatDateTime(project.dao.expectedLaunchDate, 'd MMM yyyy', false)}
                  </span>
                </div>
              )}
            </div>
            <LifecycleTracker currentStage={project.stage!} history={project.history} variant="compact" />
            {responsibleRole && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                <UserCheck className="h-3 w-3 shrink-0" />
                <span>
                  Action requise de: <span className="font-semibold text-foreground">{responsibleRole}</span>
                </span>
              </div>
            )}
          </div>
        </CardContent>
        <CardFooter>
          <Badge variant="secondary">
            {directionAbbr} &gt; {divisionAbbr}
          </Badge>
        </CardFooter>
      </Card>
    </TransitionLink>
  );
});
