'use client';

import { ProcessOverview } from '@/app/overview/components/process-overview';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';

function ProcessOverviewPage() {
  const { user } = useAuthStore();

  const isSm = user?.role === 'SM';
  const description = isSm
    ? 'Dossiers par étape dans vos directions et divisions.'
    : 'Dossiers par étape, direction et division.';

  const exportFileName = isSm ? 'suivi-processus-sm' : 'suivi-processus';

  return <ProcessOverview description={description} exportFileName={exportFileName} />;
}

export default withAuth(ProcessOverviewPage, ['Admin', 'SM', 'Consultant']);
