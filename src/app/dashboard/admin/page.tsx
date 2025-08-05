
'use client';

import { useUserStore } from '@/stores/user-store';
import AdminDashboard from '@/components/dashboards/admin-dashboard';
import { Skeleton } from '@/components/ui/skeleton';

function AdminDashboardSkeleton() {
    return (
        <div className="space-y-8">
            <div className="flex flex-wrap gap-4 items-center justify-between">
                <div>
                    <Skeleton className="h-9 w-64" />
                    <Skeleton className="h-5 w-96 mt-2" />
                </div>
                <div className="flex items-center gap-4">
                    <Skeleton className="h-10 w-48" />
                    <Skeleton className="h-10 w-32" />
                </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Skeleton className="h-28" />
                <Skeleton className="h-28" />
                <Skeleton className="h-28" />
                <Skeleton className="h-28" />
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
                <Skeleton className="lg:col-span-3 h-[400px]" />
                <Skeleton className="lg:col-span-2 h-[400px]" />
            </div>

            <div className="grid gap-6 md:grid-cols-1">
                <Skeleton className="h-[300px]" />
            </div>
        </div>
    );
}

export default function AdminDashboardPage() {
    const currentUser = useUserStore((state) => state.currentUser);

    if (!currentUser) {
        return <AdminDashboardSkeleton />;
    }

    return <AdminDashboard user={currentUser} />;
}
