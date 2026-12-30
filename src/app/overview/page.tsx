'use client';

import { Suspense } from 'react';
import { ProcessOverview } from '@/app/overview/components/process-overview';
import { OverviewPageSkeleton } from '@/components/ui/loading-skeletons';
import { LoadingGate } from '@/components/ui/loading-gate';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';

function ProcessOverviewPage() {
  const { user } = useAuthStore();

  const isSm = user?.role === 'SM';
  const description = isSm
    ? 'Dossiers par étape dans vos directions et divisions.'
    : 'Dossiers par étape, direction et division.';

  const exportFileName = isSm ? 'suivi-processus-sm' : 'suivi-processus';

  // useSearchParams (the filters live in the URL) needs a Suspense boundary
  return (
    <Suspense fallback={<OverviewPageSkeleton />}>
      <ProcessOverview description={description} exportFileName={exportFileName} />
    </Suspense>
  );
}

const AuthedProcessOverviewPage = withAuth(ProcessOverviewPage, ['Admin', 'SM', 'Consultant']);

export default function ProcessOverviewRoute() {
  return (
    <LoadingGate skeleton={<OverviewPageSkeleton />}>
      <AuthedProcessOverviewPage />
    </LoadingGate>
  );
}
