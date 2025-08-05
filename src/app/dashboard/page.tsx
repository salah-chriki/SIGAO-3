
'use client';

import { useUserStore } from '@/stores/user-store';
import StDashboard from '@/components/dashboards/st-dashboard';
import SmDashboard from '@/components/dashboards/sm-dashboard';
import CeDashboard from '@/components/dashboards/ce-dashboard';
import SbDashboard from '@/components/dashboards/sb-dashboard';
import TpDashboard from '@/components/dashboards/tp-dashboard';
import SorDashboard from '@/components/dashboards/sor-dashboard';
import { Skeleton } from '@/components/ui/skeleton';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import AdminDashboard from '@/components/dashboards/admin-dashboard';

function DashboardLoadingSkeleton() {
    return (
      <div className="space-y-8">
          <div className="space-y-2">
            <Skeleton className="h-10 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-48 rounded-lg" />
              <Skeleton className="h-48 rounded-lg" />
              <Skeleton className="h-48 rounded-lg" />
          </div>
      </div>
    );
}

export default function DashboardPage() {
  const currentUser = useUserStore((state) => state.currentUser);
  const router = useRouter();

  useEffect(() => {
    if (currentUser?.role === 'Admin') {
      router.replace('/dashboard/admin');
    }
  }, [currentUser, router]);

  if (!currentUser || currentUser.role === 'Admin') {
    return <DashboardLoadingSkeleton />;
  }
  
  switch (currentUser.role) {
    case 'ST':
      return <StDashboard user={currentUser} />;
    case 'SM':
      return <SmDashboard user={currentUser} />;
    case 'CE':
      return <CeDashboard user={currentUser} />;
    case 'SB':
      return <SbDashboard user={currentUser} />;
    case 'SOR':
      return <SorDashboard user={currentUser} />;
    case 'TP':
      return <TpDashboard user={currentUser} />;
    default:
        return <div>Rôle invalide. Veuillez vous reconnecter.</div>;
  }
}
