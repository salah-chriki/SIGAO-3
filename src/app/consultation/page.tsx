'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { withAuth } from '@/hooks/withAuth';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/shared/load-error';
import { ConsultationPageSkeleton } from '@/components/ui/loading-skeletons';
import { ConsultationWizard } from '@/components/consultation/consultation-wizard';
import { MyContributions } from '@/components/consultation/my-contributions';
import { getMySubmissions, getQuestionnaire, type MySubmission } from '@/lib/consultation';
import type { Questionnaire } from '@/lib/consultation-rules';
import { PAGE_STACK } from '@/lib/page-frames';

/**
 * « Consultation SIGAO »: the link shared with ONSSA staff before production. Every signed-in user answers the
 * questionnaire (served by the API, adapted to their service) and follows what became of their points. A signed-out
 * visitor signs in and comes back here (withAuth keeps the return path).
 */
function ConsultationPage() {
  const [questionnaire, setQuestionnaire] = useState<Questionnaire | null>(null);
  // null until they answer: the page appears once, with them under the questionnaire
  const [mine, setMine] = useState<MySubmission[] | null>(null);
  const [error, setError] = useState(false);

  const loadMine = useCallback(() => {
    getMySubmissions()
      .then(setMine)
      .catch(() => setMine([]));
  }, []);

  const fetchAll = useCallback(() => {
    getQuestionnaire()
      .then(setQuestionnaire)
      .catch(() => setError(true));
    loadMine();
  }, [loadMine]);
  const load = useCallback(() => {
    setError(false);
    fetchAll();
  }, [fetchAll]);

  useEffect(fetchAll, [fetchAll]);

  if (!error && (!questionnaire || !mine)) return <ConsultationPageSkeleton />;
  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Consultation SIGAO"
        description="Signalez une difficulté ou proposez une amélioration avant la mise en production."
        actions={
          questionnaire?.canReview ? (
            <Button asChild variant="outline">
              <Link href="/admin/consultation">
                <ClipboardList aria-hidden="true" />
                Examiner les contributions
              </Link>
            </Button>
          ) : undefined
        }
      />
      {error ? (
        <LoadError
          title="Le questionnaire n’a pas pu être chargé"
          description="Vérifiez votre connexion puis réessayez. Vos réponses déjà saisies sont conservées sur cet appareil."
          onRetry={load}
        />
      ) : !questionnaire ? null : (
        <>
          <ConsultationWizard questionnaire={questionnaire} onSubmitted={loadMine} />
          <MyContributions submissions={mine ?? []} themes={questionnaire.themes} />
        </>
      )}
    </div>
  );
}

export default withAuth(ConsultationPage);
