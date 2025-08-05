
'use client';

import { useAuthStore } from '@/stores/auth-store';
import AdminDashboard from '@/components/dashboards/admin-dashboard';
import { withAuth } from '@/hooks/withAuth';


function AdminDashboardPage() {
    const { user } = useAuthStore();

    if (!user) {
        return null; // Or a loading skeleton
    }

    return <AdminDashboard user={user} />;
}

export default withAuth(AdminDashboardPage, ['Admin']);
