'use client';

import { useMemo, useState } from 'react';
import { differenceInDays } from 'date-fns';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, CircleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import type { Project } from '@/lib/types';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { formatDateTime, parseApiDate } from '@/lib/formatDateTime';
import { calculateTimelineDates } from '@/lib/timeline-logic';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface SmDelayAlertProps {
  projects: Project[];
}

// Define alert types
type AlertType = 'overdue' | 'approaching' | 'critical';

interface ProjectWithAlertInfo {
  project: Project;
  delayDays: number;
  alertType: AlertType;
  daysUntilApproval?: number;
}

function findEventDate(history: any[], actionString: string | null): Date | null {
  if (!actionString) return null;
  const event = history.find(h => h.action.includes(actionString));
  return event ? new Date(formatDateTime(event.actionDate ?? event.timestamp)) : null;
}

export function SmDelayAlert({ projects }: SmDelayAlertProps) {
  const router = useRouter();
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  // Find projects with delays or approaching deadlines
  const alertProjects = useMemo(() => {
    const processedProjects: ProjectWithAlertInfo[] = projects
      .filter(project => {
        // Only consider projects in relevant stages
        const relevantStages = ['TENDERING', 'AWARDING', 'CONTRACTING', 'EXECUTION', 'RECEPTION', 'LIQUIDATION'];
        if (!relevantStages.includes(project.stage!)) return false;

        // Check if we have a launch date
        const launchDate = parseApiDate(project.dao.expectedLaunchDate);
        if (!launchDate) return false;

        // Find the actual opening date (BIDDING_CLOSED_OPENING_PLIS)
        const openingDate = findEventDate(project.history, HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS);
        if (!openingDate) return false;

        // Calculate the provisional approval notification date using the central logic
        const totalBudget =
          project.dao.lots?.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0) ||
          project.dao.estimatedBudget ||
          0;
        const marketEstimation =
          project.markets
            ?.filter(m => m.stage !== 'CLOSED')
            .reduce((sum, m) => {
              return sum + (m.lots?.reduce((s, l) => s + (l.estimatedBudget || 0), 0) || 0);
            }, 0) ||
          project.dao.estimatedBudget ||
          0;

        const dates = calculateTimelineDates(launchDate, totalBudget, marketEstimation);
        const provisionalApprovalNotificationDate = dates.dateNotification;

        // Calculate delay in days between actual opening date and provisional approval notification date
        const delayDays = differenceInDays(provisionalApprovalNotificationDate, openingDate);

        // Check if it's overdue (60+ days)
        const isOverdue = delayDays >= 60;

        // Check if approaching deadline
        const today = new Date();
        const daysUntilApproval = differenceInDays(provisionalApprovalNotificationDate, today);
        const isApproaching = daysUntilApproval <= 7 && daysUntilApproval > 0;

        // Alert if either condition is met
        return isOverdue || isApproaching;
      })
      .map(project => {
        // Calculate the delay for each project
        const launchDate = parseApiDate(project.dao.expectedLaunchDate);
        const openingDate = findEventDate(project.history, HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS);

        if (!launchDate || !openingDate) {
          return {
            project,
            delayDays: 0,
            alertType: 'overdue' as AlertType,
            daysUntilApproval: undefined,
          };
        }

        // Calculate the provisional approval notification date using the central logic
        const totalBudget =
          project.dao.lots?.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0) ||
          project.dao.estimatedBudget ||
          0;
        const marketEstimation =
          project.markets
            ?.filter(m => m.stage !== 'CLOSED')
            .reduce((sum, m) => {
              return sum + (m.lots?.reduce((s, l) => s + (l.estimatedBudget || 0), 0) || 0);
            }, 0) ||
          project.dao.estimatedBudget ||
          0;

        const dates = calculateTimelineDates(launchDate, totalBudget, marketEstimation);
        const provisionalApprovalNotificationDate = dates.dateNotification;

        const delayDays =
          openingDate && provisionalApprovalNotificationDate
            ? differenceInDays(provisionalApprovalNotificationDate, openingDate)
            : 0;

        // Determine alert type
        const today = new Date();
        const daysUntilApproval = differenceInDays(provisionalApprovalNotificationDate, today);

        let alertType: AlertType = 'overdue';
        if (delayDays >= 60) {
          alertType = 'overdue';
        } else if (daysUntilApproval <= 3 && daysUntilApproval > 0) {
          alertType = 'critical'; // Within 3 days
        } else if (daysUntilApproval <= 7 && daysUntilApproval > 0) {
          alertType = 'approaching'; // Within 7 days
        }

        return {
          project,
          delayDays,
          alertType,
          daysUntilApproval,
        };
      });

    // Sort by alert priority: overdue first, then critical approaching, then approaching
    return processedProjects.sort((a, b) => {
      const priorityOrder = { overdue: 1, critical: 2, approaching: 3 };
      if (priorityOrder[a.alertType] !== priorityOrder[b.alertType]) {
        return priorityOrder[a.alertType] - priorityOrder[b.alertType];
      }
      // For same alert type, sort by delay (highest first) or days until approval (lowest first)
      if (a.alertType === 'overdue') {
        return b.delayDays - a.delayDays; // Highest delay first
      } else {
        return (a.daysUntilApproval || 0) - (b.daysUntilApproval || 0); // Soonest deadline first
      }
    });
  }, [projects]);

  if (!isVisible || alertProjects.length === 0) {
    return null;
  }

  // Show only the top 5 projects by default, unless user wants to see all
  const projectsToShow = showAllProjects ? alertProjects : alertProjects.slice(0, 5);

  // Determine overall alert variant based on highest priority alert
  const highestPriorityAlert = alertProjects[0]?.alertType || 'overdue';
  const alertVariant = highestPriorityAlert === 'overdue' ? 'destructive' : 'warning';

  // Determine which icon to use based on highest priority alert
  const AlertIcon = highestPriorityAlert === 'overdue' ? CircleAlert : AlertTriangle;

  return (
    <Alert variant={alertVariant} className="mb-6 relative">
      <button
        onClick={() => setIsVisible(false)}
        className="absolute top-2 right-2 p-1 rounded-full hover:bg-warning/20 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 transition-colors"
        aria-label="Fermer l'alerte"
      >
        <X className="h-4 w-4" />
      </button>

      <AlertIcon className="h-5 w-5" />
      <AlertTitle className="text-base">
        {highestPriorityAlert === 'overdue'
          ? "Délai d'approbation dépassé"
          : "Date d'approbation prévisionnelle proche"}
      </AlertTitle>
      <AlertDescription>
        <div className="mb-4 text-sm">
          {alertProjects.length === 1 ? (
            <>
              Le projet <span className="font-semibold">"{alertProjects[0].project.name}"</span>{' '}
              {alertProjects[0].project.dao?.reference && <span>(Réf: {alertProjects[0].project.dao.reference})</span>}{' '}
              {alertProjects[0].alertType === 'overdue' ? (
                <>
                  a un délai de <span className="font-semibold">{alertProjects[0].delayDays} jours</span> entre
                  l'ouverture des plis et la notification d'approbation prévisionnelle, ce qui dépasse le seuil de 60
                  jours.
                </>
              ) : (
                <>
                  approche sa date de notification d'approbation prévisionnelle dans{' '}
                  <span className="font-semibold">{alertProjects[0].daysUntilApproval} jours</span>.
                </>
              )}
            </>
          ) : (
            <>
              {alertProjects.filter(p => p.alertType === 'overdue').length > 0 && (
                <div className="mb-1">
                  {alertProjects.filter(p => p.alertType === 'overdue').length} projets ont un délai dépassant 60 jours
                  entre l'ouverture des plis et la notification d'approbation prévisionnelle.
                </div>
              )}
              {alertProjects.filter(p => p.alertType !== 'overdue').length > 0 && (
                <div>
                  {alertProjects.filter(p => p.alertType !== 'overdue').length} projets approchent leur date de
                  notification d'approbation prévisionnelle.
                </div>
              )}
            </>
          )}
        </div>

        {alertProjects.length > 1 && (
          <ul className="mb-4 space-y-3">
            {projectsToShow.map(projectWithInfo => (
              <li
                key={projectWithInfo.project.id}
                className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 rounded-lg border bg-background hover:bg-muted/50 transition-colors gap-3"
              >
                <div className="flex-1 min-w-0 w-full">
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="font-medium text-sm truncate w-full text-left">
                          {projectWithInfo.project.name}
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{projectWithInfo.project.name}</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                  {projectWithInfo.project.dao?.reference && (
                    <div className="text-xs text-muted-foreground mt-1">
                      Réf: {projectWithInfo.project.dao.reference}
                    </div>
                  )}
                  <div className="text-xs mt-2">
                    {projectWithInfo.alertType === 'overdue' ? (
                      <span className="inline-flex items-center rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
                        Dépassement: {projectWithInfo.delayDays} jours
                      </span>
                    ) : projectWithInfo.alertType === 'critical' ? (
                      <span className="inline-flex items-center rounded-full bg-warning/10 px-2.5 py-0.5 text-xs font-medium text-warning-text">
                        Critique: {projectWithInfo.daysUntilApproval} jours restants
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-warning/10 px-2.5 py-0.5 text-xs font-medium text-warning-text">
                        Proche: {projectWithInfo.daysUntilApproval} jours restants
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                  <div className="text-right">
                    {projectWithInfo.alertType === 'overdue' ? (
                      <div className="font-semibold text-sm">{projectWithInfo.delayDays} jours</div>
                    ) : (
                      <div className="font-semibold text-sm">{projectWithInfo.daysUntilApproval} jours</div>
                    )}
                    <div className="text-xs text-muted-foreground">
                      {projectWithInfo.alertType === 'overdue' ? 'de retard' : 'restants'}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push(`/dao/${projectWithInfo.project.id}`)}
                    className="h-8 px-3 whitespace-nowrap text-xs"
                  >
                    Voir
                  </Button>
                </div>
              </li>
            ))}
            {alertProjects.length > 5 && !showAllProjects && (
              <li className="text-center pt-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAllProjects(true)}
                  className="h-8 px-3 text-sm font-medium"
                >
                  Voir tous les {alertProjects.length} projets
                </Button>
              </li>
            )}
            {showAllProjects && alertProjects.length > 5 && (
              <li className="text-center pt-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAllProjects(false)}
                  className="h-8 px-3 text-sm font-medium"
                >
                  Voir moins
                </Button>
              </li>
            )}
          </ul>
        )}

        {alertProjects.length === 1 && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push(`/dao/${alertProjects[0].project.id}`)}>
              Voir le projet
            </Button>
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}
