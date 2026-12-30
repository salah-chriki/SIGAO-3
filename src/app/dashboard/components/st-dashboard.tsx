'use client';

import { isContracted } from '@/lib/dao-follow-up';
import { useMemo } from 'react';
import { useUrlParam } from '@/hooks/use-url-param';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import type { User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { ProjectCard } from '@/components/shared/project-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { DashboardSectionSkeleton } from '@/components/ui/loading-skeletons';
import { EmptyState } from '@/components/ui/empty-state';
import { PROJECT_STAGES } from '@/lib/organization';
import { rolesWaitedOn } from '@/lib/task-inbox';

interface StDashboardProps {
  user: User;
}

/** Stages after contractualisation: the app's workflow ends there, these dossiers are done from its point of view. */
const AFTER_CONTRACTING: string[] = [
  PROJECT_STAGES.EXECUTION,
  PROJECT_STAGES.RECEPTION,
  PROJECT_STAGES.LIQUIDATION,
  PROJECT_STAGES.CLOSED,
];

const PAGE = 8;

type View = 'suivi' | 'contractualises';
const VIEWS: readonly View[] = ['suivi', 'contractualises'];

/**
 * The ST's follow-up: the dossiers in another service's hands. What waits on the ST (corrections, drafts,
 * signatures) is in the inbox above and is not repeated here.
 */
export default function StDashboard({ user }: StDashboardProps) {
  const { projects, loaded, error } = useDashboardProjects();
  const [view, setView] = useUrlParam<View>('vue', 'suivi', { allowed: VIEWS });

  const { withOthers, done } = useMemo(() => {
    const withOthers = [];
    const done = [];
    for (const p of projects) {
      // « Contractualisés »: past contractualisation, or every market with its ordre de service (the circuit's end)
      if (AFTER_CONTRACTING.includes(p.stage as string) || isContracted(p)) done.push(p);
      else if (!rolesWaitedOn(p).includes('ST')) withOthers.push(p);
    }
    return { withOthers, done };
  }, [projects]);
  const list = view === 'suivi' ? withOthers : done;
  const { visible, remaining, more } = useShowMore(list, PAGE, view);

  // The inbox above reports a failed load; this section stays out of the way
  if (error) return null;
  if (!loaded) return <DashboardSectionSkeleton variant="cards" />;

  const canCreate = !!user.projectAccesses && user.projectAccesses.length > 0;

  const tabs: { id: View; label: string; count: number }[] = [
    { id: 'suivi', label: 'Chez d’autres services', count: withOthers.length },
    { id: 'contractualises', label: 'Contractualisés', count: done.length },
  ];

  return (
    <section aria-labelledby="st-follow-up">
      <Card>
        <CardHeader className="space-y-3">
          <div className="space-y-1">
            <h2 id="st-follow-up" className="text-xl font-semibold tracking-tight">
              Suivi de mes appels d’offres
            </h2>
            <CardDescription>
              Les dossiers qui avancent chez d’autres services : aucune action n’est attendue de vous pour le moment.
            </CardDescription>
          </div>
          {!canCreate && (
            <p className="text-sm text-muted-foreground">
              Pour créer un DAO, un accès à un projet doit vous être attribué : contactez l’administrateur.
            </p>
          )}
          <div role="group" aria-label="Afficher" className="flex flex-wrap gap-2">
            {tabs.map(tab => (
              <Button
                key={tab.id}
                type="button"
                size="sm"
                variant={view === tab.id ? 'secondary' : 'outline'}
                aria-pressed={view === tab.id}
                onClick={() => setView(tab.id)}
              >
                {tab.label}
                <span className="text-xs tabular-nums text-muted-foreground">{tab.count}</span>
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {list.length === 0 ? (
            <EmptyState
              title={view === 'suivi' ? 'Aucun dossier chez d’autres services' : 'Aucun dossier contractualisé'}
              description={
                view === 'suivi'
                  ? 'Vos dossiers soumis apparaîtront ici pendant leur validation, leur publication et leur attribution.'
                  : undefined
              }
            />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visible.map(project => (
                  <ProjectCard key={project.id} project={project} viewerId={user.id} />
                ))}
              </div>
              <ShowMoreButton remaining={remaining} onClick={more} label="appels d’offres" />
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
