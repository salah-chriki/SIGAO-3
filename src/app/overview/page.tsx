
'use client';

import { ProcessOverview } from '@/app/overview/components/process-overview';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';

function ProcessOverviewPage() {
    const { user } = useAuthStore();

    const isSm = user?.role === 'SM';
    const description = isSm
        ? "Vue d'ensemble de vos directions et divisions avec accès aux projets."
        : "Vue d'ensemble en temps réel de tous les appels d’offres à travers les différentes étapes du cycle de vie, regroupés par direction et division.";

    const exportFileName = isSm ? 'suivi-processus-sm' : 'suivi-processus';

    return (
        <ProcessOverview
            description={description}
            exportFileName={exportFileName}
        />
    );
}

export default withAuth(ProcessOverviewPage, ['Admin', 'SM', 'Consultant']);
