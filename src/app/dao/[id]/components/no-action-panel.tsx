'use client';

import { useMemo } from 'react';
import { CalendarClock, CheckCircle2, FolderOpen, Hourglass } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { Project } from '@/lib/types';
import { PROJECT_STAGES } from '@/lib/organization';
import { getRoleFullName } from '@/lib/role-labels';
import { currentOwners } from './dao-status-strip';
import type { DaoTab } from './dao-tabs';

/**
 * The "Action" tab when the user has nothing to do on the dossier at this stage: say so plainly, say who the dossier
 * is waiting on and for what, and point to the tabs that are still useful (the dossier, the schedule).
 */
export function NoActionPanel({ project, onOpenTab }: { project: Project; onOpenTab?: (tab: DaoTab) => void }) {
  const owners = useMemo(() => currentOwners(project), [project]);
  const closed = project.stage === PROJECT_STAGES.CLOSED;
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-4 p-4 pt-4 sm:flex-row sm:p-6 sm:pt-6">
        <span className="rounded-full bg-muted p-3" aria-hidden="true">
          {closed ? (
            <CheckCircle2 className="h-6 w-6 text-success" />
          ) : (
            <Hourglass className="h-6 w-6 text-muted-foreground" />
          )}
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">
              {closed ? 'Dossier clôturé' : 'Rien à faire pour vous à cette étape'}
            </h3>
            {owners.length > 0 ? (
              <ul className="space-y-1 text-sm text-muted-foreground">
                {owners.map(owner => (
                  <li key={`${owner.role}:${owner.action}`}>
                    En attente du <span className="font-medium text-foreground">{getRoleFullName(owner.role)}</span> :{' '}
                    {owner.action.charAt(0).toLowerCase() + owner.action.slice(1)}.
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                {closed
                  ? 'Plus aucune action n’est attendue sur ce dossier.'
                  : 'Aucune action n’est en attente pour le moment.'}
              </p>
            )}
            {!closed && (
              <p className="text-sm text-muted-foreground">
                Vous serez notifié lorsque votre intervention sera nécessaire.
              </p>
            )}
          </div>
          {onOpenTab && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => onOpenTab('dao')}>
                <FolderOpen aria-hidden="true" />
                Consulter le dossier
              </Button>
              <Button variant="outline" size="sm" onClick={() => onOpenTab('timeline')}>
                <CalendarClock aria-hidden="true" />
                Voir l’échéancier
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
