'use client';

import { PageHeader } from '@/components/ui/page-header';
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

export default withAuth(OverviewReportPage, ['Admin', 'Consultant']);
