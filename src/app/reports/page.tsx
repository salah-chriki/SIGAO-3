'use client';

import { PageHeader } from '@/components/ui/page-header';
import { LoadingGate } from '@/components/ui/loading-gate';
import { ReportsOverviewSkeleton } from '@/components/ui/loading-skeletons';
import { withAuth } from '@/hooks/withAuth';
import { AdminOverview } from '@/components/admin/dashboard/overview';
import { DirectionFilter, SupervisionProvider } from '@/components/admin/dashboard/supervision-context';
import { PAGE_STACK } from '@/lib/page-frames';

/** Admin / Consultant: the figures, charts and recent activity that used to sit under the supervision inbox. */
function OverviewReportPage() {
  return (
    <SupervisionProvider>
      <div className={PAGE_STACK}>
        <PageHeader
          title="Vue d’ensemble"
          description="Les appels d’offres en chiffres, par étape et par direction, et l’activité récente."
          actions={<DirectionFilter />}
        />
        <AdminOverview />
      </div>
    </SupervisionProvider>
  );
}

const AuthedOverviewReportPage = withAuth(OverviewReportPage, ['Admin', 'Consultant']);

export default function OverviewReportRoute() {
  return (
    <LoadingGate skeleton={<ReportsOverviewSkeleton />}>
      <AuthedOverviewReportPage />
    </LoadingGate>
  );
}
