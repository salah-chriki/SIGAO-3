'use client';

import * as React from 'react';
import { ArrowRight, CheckCircle2, Hourglass } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StatusBadge } from '@/components/ui/status-badge';
import { HistoryLog } from '@/components/shared/history-log';
import { ProvisionalTimeline } from './provisional-timeline';
import { rulesFor } from '@/lib/task-inbox';
import { getRoleLabel } from '@/lib/role-labels';
import { PROJECT_STAGES } from '@/lib/organization';
import { cn } from '@/lib/utils';
import type { Project, User, UserRole } from '@/lib/types';

export type WorkspaceTab = 'dao' | 'timeline' | 'history' | (string & {});

export interface DaoWorkspaceProps {
  project: Project;
  user: User;
  /** The role's own controls for this stage (forms, decision buttons). Shown in the "Prochaine action" panel. */
  actions?: React.ReactNode;
  /** The documents and details block (each role passes DaoDetails with its own document rights). */
  details: React.ReactNode;
  showHistory: boolean;
  /** More reference tabs on the left, e.g. the actors for Admin. */
  extraTabs?: { value: string; label: string; content: React.ReactNode }[];
  /** Controlled left tab, so an action can bring the documents into view ("Voir les documents"). */
  tab?: WorkspaceTab;
  onTabChange?: (tab: WorkspaceTab) => void;
}

/**
 * Who has to act on the dossier now, in one sentence, from the same rules as the "Mes tâches" inbox.
 * The viewer's own task first and in words ("À vous d'agir"), otherwise who the dossier is waiting for.
 */
export function NextActionSummary({ project, role }: { project: Project; role: UserRole }) {
  const rules = rulesFor(project);
  const mine = rules.filter(r => r.role === role);
  const others = rules.filter(r => r.role !== role);

  if (project.stage === PROJECT_STAGES.CLOSED) {
    return (
      <p className="flex items-center gap-2">
        <CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" />
        Dossier clôturé : aucune action attendue.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {mine.length > 0 ? (
        <div className="space-y-2">
          <StatusBadge tone={mine.some(r => r.kind === 'correction') ? 'danger' : 'pending'}>À vous d’agir</StatusBadge>
          <ul className="space-y-1">
            {mine.map(r => (
              <li key={r.action} className="flex items-start gap-2 font-medium">
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {r.action}
                  {r.note && <span className="block font-normal text-muted-foreground">{r.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Hourglass className="h-4 w-4 shrink-0" aria-hidden="true" />
          Aucune action de votre part pour le moment.
        </p>
      )}
      {others.length > 0 && (
        <div>
          <p className="text-sm font-medium">En attente de :</p>
          <ul className="mt-1 space-y-1 text-sm">
            {others.map(r => (
              <li key={`${r.role}-${r.action}`}>
                <span className="font-medium">{getRoleLabel(r.role)}</span> — {r.action}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * The DAO page for every role: documents, details, schedule and history on the left; on the right a panel that
 * stays in view and says what happens next, with the role's controls for this stage. On narrow screens the panel
 * comes first, since acting is what the user came for.
 */
export function DaoWorkspace({
  project,
  user,
  actions,
  details,
  showHistory,
  extraTabs = [],
  tab,
  onTabChange,
}: DaoWorkspaceProps) {
  const [ownTab, setOwnTab] = React.useState<WorkspaceTab>('dao');
  const current = tab ?? ownTab;
  const setTab = (value: string) => (onTabChange ? onTabChange(value) : setOwnTab(value));
  const panelHeadingId = React.useId();

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section
        aria-labelledby={panelHeadingId}
        className={cn(
          'order-first space-y-4 rounded-lg border bg-card p-4 shadow-sm md:p-6 lg:order-last',
          // Fixed beside the reference material: scrolls on its own when the controls are long
          'lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto'
        )}
      >
        <h2 id={panelHeadingId} className="text-xl font-semibold tracking-tight">
          Prochaine action
        </h2>
        <NextActionSummary project={project} role={user.role as UserRole} />
        {actions && <div className="space-y-4 border-t pt-4">{actions}</div>}
      </section>

      <Tabs value={current} onValueChange={setTab} className="min-w-0">
        <TabsList className="flex h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="dao">Détails et documents</TabsTrigger>
          <TabsTrigger value="timeline">Échéancier</TabsTrigger>
          {extraTabs.map(t => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
          {showHistory && <TabsTrigger value="history">Historique</TabsTrigger>}
        </TabsList>
        <TabsContent value="dao" className="mt-4">
          {details}
        </TabsContent>
        <TabsContent value="timeline" className="mt-4">
          <ProvisionalTimeline project={project} />
        </TabsContent>
        {extraTabs.map(t => (
          <TabsContent key={t.value} value={t.value} className="mt-4">
            {t.content}
          </TabsContent>
        ))}
        {showHistory && (
          <TabsContent value="history" className="mt-4">
            <HistoryLog history={project.history} markets={project.markets} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
