'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarClock, ClipboardCheck, FileText, FolderOpen, History, Users, type LucideIcon } from 'lucide-react';
import { TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import type { Project, User } from '@/lib/types';
import { buildProjectSchedule, overdueCount } from '@/lib/project-timeline';
import { currentOwners } from './dao-status-strip';
import { HISTORY_STAGE_PARAM } from '@/components/shared/history-log';

/**
 * The DAO page's tabs: one name per tab whatever the role, and a slug for the URL (?tab=dossier) so a notification
 * or a shared link can open a given tab and a refresh keeps it.
 */
export const DAO_TABS = {
  actions: { label: 'Action', slug: 'action', icon: ClipboardCheck },
  documents: { label: 'Documents', slug: 'documents', icon: FileText },
  dao: { label: 'Dossier', slug: 'dossier', icon: FolderOpen },
  timeline: { label: 'Échéancier', slug: 'echeancier', icon: CalendarClock },
  actors: { label: 'Acteurs', slug: 'acteurs', icon: Users },
  history: { label: 'Historique', slug: 'historique', icon: History },
} as const satisfies Record<string, { label: string; slug: string; icon: LucideIcon }>;

export type DaoTab = keyof typeof DAO_TABS;

/**
 * The active tab among `tabs` (the first is the default), kept in ?tab=. An unknown or unavailable slug falls back
 * to the default. The URL is written with history.replaceState, which Next follows without a server round trip:
 * switching tabs adds no history entry and fetches nothing.
 */
export function useDaoTab(tabs: readonly DaoTab[]) {
  const slug = useSearchParams()?.get('tab') ?? null;
  const fromUrl = tabs.find(tab => DAO_TABS[tab].slug === slug) ?? tabs[0];
  const [tab, setTab] = useState<DaoTab>(fromUrl);
  const defaultTab = tabs[0];

  // The URL moved on its own (a link to another tab of this page)
  const [urlTab, setUrlTab] = useState(fromUrl);
  if (urlTab !== fromUrl) {
    setUrlTab(fromUrl);
    setTab(fromUrl);
  }

  const selectTab = useCallback(
    (next: string) => {
      const value = next as DaoTab;
      setTab(value);
      const url = new URL(window.location.href);
      if (value === defaultTab) url.searchParams.delete('tab');
      else url.searchParams.set('tab', DAO_TABS[value].slug);
      window.history.replaceState(window.history.state, '', url);
    },
    [defaultTab]
  );

  return [tab, selectTab] as const;
}

/** The tab bar's id: where the page scrolls to when something outside the tabs opens one */
export const DAO_TABS_ID = 'dao-tabs';

/**
 * Opens the history tab narrowed to a stage, from outside the tabs (the stage tracker above them): the URL changes
 * like a tab switch (replaceState, followed by useSearchParams), then the tab bar scrolls into view and the history
 * tab gets the focus, so keyboard and screen-reader users land where the result is.
 */
export function openHistoryAtStage(stage: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('tab', DAO_TABS.history.slug);
  url.searchParams.set(HISTORY_STAGE_PARAM, stage);
  // `null`, not history.state: Next skips its useSearchParams sync when given its own internal state
  window.history.replaceState(null, '', url);
  // After React has switched the tab
  window.setTimeout(() => {
    const bar = document.getElementById(DAO_TABS_ID);
    if (!bar) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    bar.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    bar.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
  }, 50);
}

// One row at every width: the labels are short enough, and a 2×2 grid on phones hid which tab was open
const COLUMNS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' };

/** What each tab shows next to its name: is it the user's turn, how many milestones are late, how many events */
function useTabHints(project?: Project, user?: User) {
  return useMemo(() => {
    if (!project) return {};
    const mine = !!user && currentOwners(project).some(owner => owner.role === user.role);
    const late = overdueCount(buildProjectSchedule(project));
    const events = project.history?.length ?? 0;
    return { mine, late, events };
  }, [project, user]);
}

/**
 * The tab bar. With the project (and the user), each tab says what waits inside it without opening it: a dot on
 * "Action" when it is the user's turn, the number of pieces left to read or decide on "Documents" (given by the view,
 * which knows its gate), the number of late milestones on "Échéancier", the number of events on "Historique". The
 * hints are also spelled out for screen readers.
 */
export function DaoTabsList({
  tabs,
  project,
  user,
  documentsTodo,
}: {
  tabs: readonly DaoTab[];
  project?: Project;
  user?: User;
  /** Pieces this user still has to read or decide on at this stage */
  documentsTodo?: number;
}) {
  const hints = useTabHints(project, user);
  return (
    <TabsList id={DAO_TABS_ID} className={cn('grid h-auto w-full scroll-mt-4', COLUMNS[tabs.length] ?? 'grid-cols-2')}>
      {tabs.map(tab => {
        const { label, icon: Icon } = DAO_TABS[tab];
        return (
          <TabsTrigger key={tab} value={tab} className="min-w-0 gap-2 px-1 text-xs sm:px-3 sm:text-sm">
            <Icon className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />
            <span className="truncate">{label}</span>
            {/* The spaces keep the accessible name readable: "Historique 20 événements" */}
            {tab === 'actions' && hints.mine && (
              <>
                {' '}
                <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <span className="sr-only">(à vous d’agir)</span>
              </>
            )}
            {tab === 'documents' && !!documentsTodo && ' '}
            {tab === 'documents' && !!documentsTodo && (
              <span className="rounded-full bg-warning-subtle px-2 text-xs font-semibold text-warning-text tabular-nums ring-1 ring-warning-border">
                {documentsTodo}
                <span className="sr-only"> {documentsTodo > 1 ? 'pièces à traiter' : 'pièce à traiter'}</span>
              </span>
            )}
            {tab === 'timeline' && !!hints.late && ' '}
            {tab === 'timeline' && !!hints.late && (
              <span className="rounded-full bg-destructive-subtle px-2 text-xs font-semibold text-destructive tabular-nums">
                {hints.late}
                <span className="sr-only"> {hints.late > 1 ? 'jalons en retard' : 'jalon en retard'}</span>
              </span>
            )}
            {tab === 'history' && !!hints.events && ' '}
            {tab === 'history' && !!hints.events && (
              <span className="hidden rounded-full bg-muted-subtle px-2 text-xs text-muted-foreground tabular-nums ring-1 ring-border sm:inline">
                {hints.events}
                <span className="sr-only"> événements</span>
              </span>
            )}
          </TabsTrigger>
        );
      })}
    </TabsList>
  );
}

/** A tab's panel, opened by a visually hidden H2 so the page outline goes H1 → H2 → card titles */
export function DaoTabPanel({ value, children }: { value: DaoTab; children: ReactNode }) {
  return (
    <TabsContent value={value} className="mt-6">
      <h2 className="sr-only">{DAO_TABS[value].label}</h2>
      {children}
    </TabsContent>
  );
}
