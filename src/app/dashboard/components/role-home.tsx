'use client';

import { useMemo, type ReactNode } from 'react';
import type { User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { useDirectionStore } from '@/stores/direction-store';
import { PageHeader } from '@/components/ui/page-header';
import { TaskInbox } from '@/components/shared/task-inbox';
import { AlertsDigest } from '@/components/shared/alerts-digest';
import { hasAlertCentre } from '@/lib/alerts';
import { LoadError } from '@/components/shared/load-error';
import { getTasksForUser } from '@/lib/task-inbox';
import { TaskInboxSkeleton } from '@/components/ui/loading-skeletons';
import { DirectionFilter, SupervisionProvider, useSupervision } from '@/components/admin/dashboard/supervision-context';
import { PAGE_STACK } from '@/lib/page-frames';

const SUPERVISION_ROLES = ['Admin', 'Consultant'];

function greeting(user: User) {
  return user.fullName ? `Bonjour, ${user.fullName}.` : 'Bonjour.';
}

/** Inbox of the user's own tasks, from the list the role dashboard below it reads too. */
function MyTasks({ user }: { user: User }) {
  const { projects, loaded, error, reload } = useDashboardProjects();
  const tasks = useMemo(() => getTasksForUser(projects, user), [projects, user]);
  // An empty inbox before the list has loaded, or after it failed, would wrongly say there is nothing to do
  if (!loaded) return <TaskInboxSkeleton />;
  if (error) return <LoadError onRetry={reload} />;
  return (
    <TaskInbox
      title="Dossiers en attente de votre action"
      description="Les dossiers retournés d’abord, puis les plus anciens. Ouvrez une ligne pour agir sur le dossier."
      tasks={tasks}
    />
  );
}

/** Admin / Consultant: everything waiting on someone, from the slim pending-action list. */
function SupervisionTasks() {
  const { tasks, error, reload } = useSupervision();
  const { directions } = useDirectionStore();
  const directionNames = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation || d.name])), [directions]);
  if (error) return <LoadError onRetry={reload} />;
  if (!tasks) return <TaskInboxSkeleton supervision />;
  return (
    <TaskInbox
      title="Actions en attente, tous services"
      description="Ce qui bloque l’avancement des dossiers, et qui doit agir. Les plus anciens d’abord."
      tasks={tasks}
      showWaitingFor
      directionNames={directionNames}
      emptyMessage="Aucune action en attente : tous les dossiers avancent."
    />
  );
}

/**
 * The home page of every role: one header, the task inbox, then the role's own view below it.
 * `actions` are the role's main actions, shown in the header (e.g. the ST's "Créer un DAO").
 */
export function RoleHome({ user, actions, children }: { user: User; actions?: ReactNode; children: ReactNode }) {
  const supervision = SUPERVISION_ROLES.includes(user.role);

  if (supervision) {
    return (
      <SupervisionProvider>
        <div className={PAGE_STACK}>
          <PageHeader
            title="Tableau de bord"
            description={`${greeting(user)} Voici les actions en attente dans tous les services.`}
            actions={<DirectionFilter />}
          />
          <AlertsDigest user={user} />
          <SupervisionTasks />
          {children}
        </div>
      </SupervisionProvider>
    );
  }

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Tableau de bord"
        description={`${greeting(user)} Voici ce qui attend votre action aujourd’hui.`}
        actions={actions}
      />
      {hasAlertCentre(user.role) && <AlertsDigest user={user} />}
      <MyTasks user={user} />
      {children}
    </div>
  );
}
