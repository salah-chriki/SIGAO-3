'use client';

import { TransitionLink } from '@/components/shared/transition-link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Project, User, UserRole } from '@/lib/types';
import { cn } from '@/lib/utils';
import { LifecycleTracker } from './lifecycle-tracker';
import { Banknote, Calendar, UserCheck } from 'lucide-react';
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

  const responsibleUser = useMemo(() => {
    let roleToFind: UserRole | undefined;
    switch (project.stage) {
        case PROJECT_STAGES.VALIDATION_SM: roleToFind = 'SM'; break;
        case PROJECT_STAGES.VALIDATION_CE: roleToFind = 'CE'; break;
        case PROJECT_STAGES.CONTRACTING:
            if (!project.contract?.signedByST) roleToFind = 'ST';
            else if (!project.contract?.budgetApproved) roleToFind = 'SB';
            else roleToFind = 'SM';
            break;
        case PROJECT_STAGES.RECEPTION:
             if (project.execution?.status === 'En attente de réception' || (project.execution?.receptionCommission && !project.execution?.receptionReport)) {
                roleToFind = 'ST';
            }
            break;
        case PROJECT_STAGES.LIQUIDATION:
            if (project.payment?.status === 'En examen SOR') roleToFind = 'SOR';
            else if (project.payment?.status === 'En examen TP') roleToFind = 'TP';
            else roleToFind = 'SM';
            break;
        default: return null;
    }
    
    // Apply the User Information Display Logic Pattern:
    // 1. Check for required fields (name and role) in the direct object
    // 2. Fall back to global user arrays if direct info is unavailable
    // 3. Display combined info when both fields exist
    // 4. Provide appropriate fallback displays based on available information
    
    if (roleToFind === 'ST') {
      const user = userMap.get(project.initiatorId);
      // Check if we have both required fields (fullName and role)
      if (user && user.fullName && user.role) {
        return user;
      }
      // Fallback to global user array if direct info is incomplete
      return allUsers.find(u => u.id === project.initiatorId) || user;
    }
    
    // For other roles, find user by role and direction
    const userByRole = allUsers.find(u => u.role === roleToFind && u.directionId === project.directionId);
    
    // If we found a user, ensure it has the required fields
    if (userByRole) {
      // Check if we have both required fields (fullName and role)
      if (userByRole.fullName && userByRole.role) {
        return userByRole;
      }
      // If missing fields, try to find a better match
      return allUsers.find(u => u.id === userByRole.id && u.fullName && u.role) || userByRole;
    }
    
    return userByRole;
  }, [project, allUsers, userMap]);

  const variant = stageVariantMap[project.stage] || 'secondary';
  const borderColorClass = {
        default: 'border-t-primary',
        secondary: 'border-t-secondary',
        destructive: 'border-t-destructive',
        warning: 'border-t-warning',
        success: 'border-t-green-500',
        accent: 'border-t-accent',
        outline: 'border-t-border'
    }[variant];


  return (
    <TransitionLink href={`/dao/${project.id}`} className="block h-full">
      <Card className={cn("hover:shadow-xl transition-all duration-300 h-full flex flex-col shadow-md group border-t-4", borderColorClass, highlight && "border-2 ring-4 ring-accent/20")}>
        <CardHeader className="flex-shrink-0">
          {project.dao.reference && <p className="text-xs font-mono text-muted-foreground break-words">{project.dao.reference}</p>}
          <CardTitle className="font-headline text-lg leading-tight break-words truncate max-w-full block" title={project.name}>{project.name}</CardTitle>
          <CardDescription className="break-words">Initié par : {project.initiatorName}</CardDescription>
        </CardHeader>
        <CardContent className="flex-grow flex flex-col justify-end min-h-0">
            <div className="space-y-4">
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Banknote className="h-4 w-4 shrink-0" />
                  <span className="font-semibold text-foreground">{project.dao.estimatedBudget.toLocaleString('fr-FR')} MAD</span>
                </div>
                 {project.dao.expectedLaunchDate && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                        <Calendar className="h-4 w-4 shrink-0" />
                        <span className="font-semibold text-foreground">{formatDateTime(project.dao.expectedLaunchDate, 'd MMM yyyy')}</span>
                    </div>
                )}
              </div>
              <LifecycleTracker currentStage={project.stage} history={project.history} variant="compact" />
              {responsibleUser && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                    <UserCheck className="h-3 w-3 shrink-0" />
                    <span>Action requise de: <span className="font-semibold text-foreground">{responsibleUser.fullName} ({responsibleUser.role})</span></span>
                </div>
              )}
            </div>
        </CardContent>
        <CardFooter>
        <Badge variant="secondary">{directionAbbr} &gt; {divisionAbbr}</Badge>
        </CardFooter>
      </Card>
    </TransitionLink>
  );
});
