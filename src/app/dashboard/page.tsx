'use client';

import { redirect } from 'next/navigation';
import StDashboard from '@/app/dashboard/components/st-dashboard';
import SmDashboard from '@/app/dashboard/components/sm-dashboard';
import CeDashboard from '@/app/dashboard/components/ce-dashboard';
import SbDashboard from '@/app/dashboard/components/sb-dashboard';
import TpDashboard from '@/app/dashboard/components/tp-dashboard';
import SorDashboard from '@/app/dashboard/components/sor-dashboard';
import Dashboard from '@/app/dashboard/components/dashboard';
import { RoleHome } from '@/app/dashboard/components/role-home';
import { useAuthStore } from '@/stores/auth-store';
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

  // perf/adr/0002 step 4: with PER_VIEW_DATA on, the role home loads its own slim list instead of the full one
  return (
    <DashboardProjectsProvider enabled={homeReadsDashboardProjects(user.role)}>
      <RoleHome user={user}>{renderRoleDashboard(user)}</RoleHome>
    </DashboardProjectsProvider>
  );
}

function renderRoleDashboard(user: User) {
  switch (user.role) {
    case 'Admin':
    case 'Consultant':
      return <Dashboard user={user} />;
    case 'ST':
      return <StDashboard user={user} />;
    case 'SM':
      return <SmDashboard user={user} />;
    case 'CE':
      return <CeDashboard user={user} />;
    case 'SB':
      return <SbDashboard user={user} />;
    case 'SOR':
      return <SorDashboard user={user} />;
    case 'TP':
      return <TpDashboard user={user} />;
    default:
      return <div>Rôle invalide. Veuillez vous reconnecter.</div>;
  }
}
