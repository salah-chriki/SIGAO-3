'use client';

import { isContracted } from '@/lib/dao-follow-up';
import { useMemo, useState } from 'react';
import type { User } from '@/lib/types';
import { useDashboardProjects } from '@/hooks/use-dashboard-projects';
import { ProjectCard } from '@/components/shared/project-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { DashboardSectionSkeleton } from '@/components/ui/loading-skeletons';
import { EmptyState } from '@/components/ui/empty-state';
import { PROJECT_STAGES } from '@/lib/organization';
import { rolesWaitedOn } from '@/lib/task-inbox';
import { cn } from '@/lib/utils';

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

type View = 'others' | 'done';

/**
 * The ST's follow-up: the dossiers in another service's hands. What waits on the ST (corrections, drafts,
 * signatures) is in the inbox above and is not repeated here.
 */
export default function StDashboard({ user }: StDashboardProps) {
  const { projects, loaded, error } = useDashboardProjects();
  const [view, setView] = useState<View>('others');
  const [shown, setShown] = useState(PAGE);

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

  // The inbox above reports a failed load; this section stays out of the way
  if (error) return null;
  if (!loaded) return <DashboardSectionSkeleton variant="cards" />;

  const list = view === 'others' ? withOthers : done;
  const visible = list.slice(0, shown);
  const canCreate = !!user.projectAccesses && user.projectAccesses.length > 0;

  const tabs: { id: View; label: string; count: number }[] = [
    { id: 'others', label: 'Chez d’autres services', count: withOthers.length },
    { id: 'done', label: 'Contractualisés', count: done.length },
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
                variant={view === tab.id ? 'default' : 'outline'}
                aria-pressed={view === tab.id}
                onClick={() => {
                  setView(tab.id);
                  setShown(PAGE);
                }}
              >
                {tab.label}
                <span
                  className={cn(
                    'text-xs tabular-nums',
                    view === tab.id ? 'text-primary-foreground' : 'text-muted-foreground'
                  )}
                >
                  {tab.count}
                </span>
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {list.length === 0 ? (
            <EmptyState
              title={view === 'others' ? 'Aucun dossier chez d’autres services' : 'Aucun dossier contractualisé'}
              description={
                view === 'others'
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
              {list.length > shown && (
                <div className="flex justify-center">
                  <Button type="button" variant="outline" onClick={() => setShown(n => n + PAGE)}>
                    Afficher {Math.min(PAGE, list.length - shown)} de plus ({list.length - shown} restants)
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
