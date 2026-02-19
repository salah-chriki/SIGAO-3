'use client';

import { redirect } from 'next/navigation';
import StDashboard from '@/components/dashboards/st-dashboard';
import SmDashboard from '@/components/dashboards/sm-dashboard';
import CeDashboard from '@/components/dashboards/ce-dashboard';
import SbDashboard from '@/components/dashboards/sb-dashboard';
import TpDashboard from '@/components/dashboards/tp-dashboard';
import SorDashboard from '@/components/dashboards/sor-dashboard';
import AdminDashboard from '@/components/dashboards/admin-dashboard';
import { useAuthStore } from '@/stores/auth-store';

export default function DashboardPage() {
  const user = useAuthStore.getState().user;

  if (!user) {
    redirect('/login');
  }

  switch (user.role) {
    case 'Admin':
    case 'Consultant':
      return <AdminDashboard user={user} />;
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
