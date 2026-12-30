'use client';

import { redirect } from 'next/navigation';
import StDashboard from '@/app/dashboard/components/st-dashboard';
import CeDashboard from '@/app/dashboard/components/ce-dashboard';
import SbDashboard from '@/app/dashboard/components/sb-dashboard';
import TpDashboard from '@/app/dashboard/components/tp-dashboard';
import SorDashboard from '@/app/dashboard/components/sor-dashboard';
import { MoreLink } from '@/app/dashboard/components/more-link';
import { RoleHome } from '@/app/dashboard/components/role-home';
import { LoadingGate } from '@/components/ui/loading-gate';
import { DashboardPageSkeleton } from '@/components/ui/loading-skeletons';
import { Button } from '@/components/ui/button';
import { TransitionLink } from '@/components/shared/transition-link';
import { AreaChart, Columns3, PlusCircle } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { EmptyState } from '@/components/ui/empty-state';
import type { User } from '@/lib/types';
import { DashboardProjectsProvider } from '@/hooks/use-dashboard-projects';
import { homeReadsDashboardProjects } from '@/lib/per-view-data';

export default function DashboardPage() {
  const user = useAuthStore.getState().user;

  if (!user) {
    redirect('/login');
  }

  // FunctionalAdmin has no dossiers: straight to user management
  if (user.role === 'FunctionalAdmin') redirect('/users');

  // perf/adr/0002 step 4: the role home loads its own slim list
  return (
    <DashboardProjectsProvider enabled={homeReadsDashboardProjects(user.role)}>
      <LoadingGate skeleton={<DashboardPageSkeleton role={user.role} />}>
        <RoleHome user={user} actions={roleActions(user)}>
          {renderRoleDashboard(user)}
        </RoleHome>
      </LoadingGate>
    </DashboardProjectsProvider>
  );
}

/** The role's main action, in the page header. The ST creates DAOs, when a project gives them access. */
function roleActions(user: User) {
  if (user.role === 'ST' && user.projectAccesses && user.projectAccesses.length > 0) {
    return (
      <Button asChild>
        <TransitionLink href="/dao/new">
          <PlusCircle aria-hidden="true" />
          Créer un DAO
        </TransitionLink>
      </Button>
    );
  }
  return undefined;
}

function renderRoleDashboard(user: User) {
  switch (user.role) {
    case 'Admin':
    case 'Consultant':
      return (
        <MoreLink
          href="/reports"
          icon={AreaChart}
          title="Vue d’ensemble"
          description="Les appels d’offres en chiffres, par étape et par direction, et l’activité récente, dans Rapports."
        />
      );
    case 'ST':
      return <StDashboard user={user} />;
    case 'SM':
      return (
        <MoreLink
          href="/daos?vue=etapes"
          icon={Columns3}
          title="Appels d’offres par étape"
          description="Tous les dossiers, de l’élaboration à la contractualisation, dans Appels d’offres."
        />
      );
    case 'CE':
      return <CeDashboard user={user} />;
    case 'SB':
      return <SbDashboard user={user} />;
    case 'SOR':
      return <SorDashboard user={user} />;
    case 'TP':
      return <TpDashboard user={user} />;
    default:
      return (
        <EmptyState
          title="Votre rôle ne donne accès à aucun tableau de bord"
          description="Déconnectez-vous puis reconnectez-vous. Si le problème persiste, contactez l’administrateur."
          action={
            <Button asChild variant="outline">
              <TransitionLink href="/logout">Se déconnecter</TransitionLink>
            </Button>
          }
        />
      );
  }
}
