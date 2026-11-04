'use client';

import { useMemo, type ReactNode } from 'react';
import type { User } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';
import { usePendingActionInput } from '@/hooks/use-pending-action-input';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { PageHeader } from '@/components/ui/page-header';
import { TaskInbox } from '@/components/shared/task-inbox';
import { getAllPendingTasks, getTasksForUser } from '@/lib/task-inbox';
import { DashboardPageSkeleton } from '@/components/ui/loading-skeletons';

const SUPERVISION_ROLES = ['Admin', 'Consultant'];

function greeting(user: User) {
  return user.fullName ? `Bonjour, ${user.fullName}.` : 'Bonjour.';
}

/** Inbox of the user's own tasks, from the project list the role dashboards already load. */
function MyTasks({ user }: { user: User }) {
  const projects = useProjectStore(state => state.projects);
  const projectsLoaded = useProjectStore(state => state._hydrated);
  const tasks = useMemo(() => getTasksForUser(projects, user), [projects, user]);
  // An empty inbox before the list has loaded would wrongly say there is nothing to do
  if (!projectsLoaded) return <DashboardPageSkeleton sections={1} />;
  return (
    <TaskInbox
      title="Dossiers en attente de votre action"
      description="Les dossiers retournés d’abord, puis les plus anciens. Cliquez sur une référence pour ouvrir le dossier."
      tasks={tasks}
    />
  );
}

/** Admin / Consultant: everything waiting on someone, from the slim pending-action list. */
function SupervisionTasks() {
  const projects = usePendingActionInput();
  const { directions } = useDirectionStore();
  const directionNames = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation || d.name])), [directions]);
  const tasks = useMemo(() => getAllPendingTasks(projects ?? []), [projects]);
  if (!projects) return <DashboardPageSkeleton sections={1} />;
  return (
    <TaskInbox
      title="Actions en attente, tous services"
      description="Ce qui bloque l’avancement des dossiers, et qui doit agir."
      tasks={tasks}
      showWaitingFor
      directionNames={directionNames}
      emptyMessage="Aucune action en attente : tous les dossiers avancent."
    />
  );
}

/**
 * The home page of every role: the task inbox first, then the role's existing dashboard below it.
 */
export function RoleHome({ user, children }: { user: User; children: ReactNode }) {
  const hasHydrated = useHasHydrated();
  const supervision = SUPERVISION_ROLES.includes(user.role);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Mes tâches"
        description={`${greeting(user)} ${
          supervision
            ? 'Voici les actions en attente dans tous les services.'
            : 'Voici ce qui attend votre action aujourd’hui.'
        }`}
      />
      {!hasHydrated ? <DashboardPageSkeleton sections={1} /> : supervision ? <SupervisionTasks /> : <MyTasks user={user} />}
      {children}
    </div>
  );
}
