'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { withAuth } from '@/hooks/withAuth';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/shared/load-error';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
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
  const [mine, setMine] = useState<MySubmission[]>([]);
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

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Consultation SIGAO"
        description="Vos besoins et vos remarques avant la mise en production : circuit de validation, informations, documents, fonctionnalités, suivi des délais et ergonomie."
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
      ) : !questionnaire ? (
        <QuestionnaireSkeleton />
      ) : (
        <>
          <ConsultationWizard questionnaire={questionnaire} onSubmitted={loadMine} />
          <MyContributions submissions={mine} themes={questionnaire.themes} />
        </>
      )}
    </div>
  );
}

/** The questionnaire's shape while it loads: the progress line, then a card with a title and a few fields. */
function QuestionnaireSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Chargement du questionnaire">
      <div className="space-y-3">
        <Skeleton className="h-4 w-48 rounded-full" />
        <Skeleton className="h-2 w-full rounded-full" />
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-56 rounded-full" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-4 w-full rounded-full" />
          <Skeleton className="h-4 w-5/6 rounded-full" />
          <Skeleton className="h-4 w-2/3 rounded-full" />
        </CardContent>
      </Card>
    </div>
  );
}

export default withAuth(ConsultationPage);
