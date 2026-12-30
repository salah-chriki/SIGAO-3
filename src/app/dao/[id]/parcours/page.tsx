'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Route } from 'lucide-react';
import { daoHome } from '@/lib/dao-navigation';
import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectStore } from '@/stores/project-store';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { LoadError } from '@/components/shared/load-error';
import { JourneyTable } from '@/components/shared/journey-table';
import { HolderTotals, JourneySwimlane } from '@/components/shared/journey-swimlane';
import { JourneyPageSkeleton } from '@/components/ui/loading-skeletons';
import { getProjectJourney, getWorkCalendar } from '@/lib/data';
import { calendarDaysText, LEVEL_LABELS, workingDaysText, type Journey, type WorkCalendar } from '@/lib/follow-up';
import { hasUserPermission } from '@/lib/user-permissions';
import { DAO_PAGE_FRAME, PAGE_STACK } from '@/lib/page-frames';
import { cn } from '@/lib/utils';

/**
 * « Parcours du dossier », its own page (linkable, opened in the same tab so Back works): who held the dossier, for
 * how long, against which threshold — the time per holder, the swimlane, then the table, which is the accessible way
 * through the same values. Same access as the « Historique » tab (AccessAOHistory, or Admin); the API checks the
 * dossier's scope (GET projects/{id}/journey).
 */
function ParcoursPage() {
  const id = useParams().id as string;
  const tab = useSearchParams()?.get('tab');
  const user = useAuthStore(state => state.user);
  const detail = useProjectStore(state => state.detail);
  const fetchProjectDetail = useProjectStore(state => state.fetchProjectDetail);
  const [journey, setJourney] = useState<Journey | null>(null);
  const [calendar, setCalendar] = useState<WorkCalendar | null>(null);
  // the dossier whose journey failed to load: another dossier is not in error until it fails too
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const failed = failedFor === id;
  const allowed = !!user && (user.role === 'Admin' || hasUserPermission(user, 'AccessAOHistory'));

  const fetchJourney = useCallback(
    () =>
      Promise.all([getProjectJourney(id), getWorkCalendar().catch(() => null)]).then(
        ([j, c]) => {
          setJourney(j);
          setCalendar(c);
        },
        () => setFailedFor(id)
      ),
    [id]
  );
  const load = useCallback(() => {
    setFailedFor(null);
    return fetchJourney();
  }, [fetchJourney]);

  // Two effects: in one, the dossier's arrival (detail.id) read the journey and the calendar a second time
  useEffect(() => {
    if (allowed && detail?.id !== id) fetchProjectDetail(id);
  }, [allowed, id, detail?.id, fetchProjectDetail]);
  useEffect(() => {
    if (allowed) void fetchJourney();
  }, [allowed, fetchJourney]);

  const project = detail?.id === id ? detail.project : null;
  // The tab the user left (?tab=, set by the links here); without it, or if unknown, the dossier opens on its first tab
  const back = { href: `/dao/${id}${tab ? `?tab=${encodeURIComponent(tab)}` : ''}`, label: 'Retour au dossier' };

  if (user && !allowed)
    return (
      <main className={DAO_PAGE_FRAME}>
        <PageHeader
          title="Parcours du dossier"
          back={back}
          description="Vous n’avez pas accès à l’historique de ce dossier."
        />
      </main>
    );
  if (failed)
    return (
      <main className={DAO_PAGE_FRAME}>
        <PageHeader title="Parcours du dossier" back={back} />
        <LoadError title="Le parcours n’a pas pu être chargé" onRetry={() => void load()} />
      </main>
    );
  if (!journey) return <JourneyPageSkeleton />;

  const f = journey.followUp;
  const reference = project?.dao?.reference;
  return (
    <main className={cn(DAO_PAGE_FRAME, PAGE_STACK)}>
      <PageHeader
        back={back}
        breadcrumbs={[
          daoHome(user?.role),
          { label: reference || 'Dossier', href: `/dao/${id}` },
          { label: 'Parcours', icon: Route },
        ]}
        documentTitle={['Parcours', reference].filter(Boolean).join(' – ')}
        title="Parcours du dossier"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {reference && (
              <Badge variant="outline" className="font-mono">
                {reference}
              </Badge>
            )}
            {project?.name && <span className="min-w-0 break-words">{project.name}</span>}
          </span>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Qui a détenu le dossier, et combien de temps</CardTitle>
          <CardDescription>
            {f.totalWorkingDays != null && f.totalCalendarDays != null && (
              <>
                {f.finished ? 'Traitement terminé en ' : 'Traitement en cours depuis '}
                {workingDaysText(f.totalWorkingDays)} ({calendarDaysText(f.totalCalendarDays)})
                {journey.returns > 0 && `, ${journey.returns} retour${journey.returns > 1 ? 's' : ''} pour corrections`}
                .{' '}
              </>
            )}
            {!f.finished && f.level !== 'normal' && (
              <StatusBadge tone={f.level === 'critical' ? 'danger' : 'warning'} icon={null} className="text-xs">
                Maintenant : {LEVEL_LABELS[f.level]}
              </StatusBadge>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <HolderTotals journey={journey} />
          <JourneySwimlane journey={journey} thresholds={calendar?.thresholds} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Chaque étape</CardTitle>
          <CardDescription>
            Chaque changement d’étape enregistré, avec le temps passé en jours ouvrés (samedis, dimanches et jours
            fériés exclus) comparé aux seuils de l’étape.
            {journey.steps.some(s => s.reconstructed) &&
              ' Les étapes « reconstitué » ont été déduites de l’historique enregistré avant le suivi des changements d’étape.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <JourneyTable journey={journey} thresholds={calendar?.thresholds} bare />
        </CardContent>
      </Card>
    </main>
  );
}

export default withAuth(ParcoursPage);
