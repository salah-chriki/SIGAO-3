
'use client';

import { useAuthStore } from '@/stores/auth-store';
import StDashboard from '@/components/dashboards/st-dashboard';
import SmDashboard from '@/components/dashboards/sm-dashboard';
import CeDashboard from '@/components/dashboards/ce-dashboard';
import SbDashboard from '@/components/dashboards/sb-dashboard';
import TpDashboard from '@/components/dashboards/tp-dashboard';
import SorDashboard from '@/components/dashboards/sor-dashboard';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import AdminDashboard from '@/components/dashboards/admin-dashboard';
import { withAuth } from '@/hooks/withAuth';


function DashboardPage() {
  const { user } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (user?.role === 'Admin') {
      router.replace('/dashboard/admin');
    }
  }, [user, router]);
  
  if (!user || user.role === 'Admin') {
    return null; // or a loading spinner
  }

  switch (user.role) {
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

export default withAuth(DashboardPage);
