import { redirect } from 'next/navigation';
import { getCurrentUser, clearAuthToken } from '@/lib/auth';
import { getPasswordStatus } from '@/lib/password-status';
import StDashboard from '@/components/dashboards/st-dashboard';
import SmDashboard from '@/components/dashboards/sm-dashboard';
import CeDashboard from '@/components/dashboards/ce-dashboard';
import SbDashboard from '@/components/dashboards/sb-dashboard';
import TpDashboard from '@/components/dashboards/tp-dashboard';
import SorDashboard from '@/components/dashboards/sor-dashboard';
import AdminDashboard from '@/components/dashboards/admin-dashboard';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  
  if (!user) {
    // Clear the auth token cookie since it's invalid
    await clearAuthToken();
    redirect('/login');
  }
  
  // Check password status
  const passwordStatus = await getPasswordStatus();
  if (passwordStatus?.needsChange) {
    redirect('/reset-password');
  }

  switch (user.role) {
    case 'Admin':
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