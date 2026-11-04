'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

/**
 * The DAO page's tabs: one name per tab whatever the role, and a slug for the URL (?tab=dossier) so a notification
 * or a shared link can open a given tab and a refresh keeps it.
 */
export const DAO_TABS = {
  actions: { label: 'Action', slug: 'action' },
  dao: { label: 'Dossier', slug: 'dossier' },
  timeline: { label: 'Échéancier', slug: 'echeancier' },
  actors: { label: 'Acteurs', slug: 'acteurs' },
  history: { label: 'Historique', slug: 'historique' },
} as const;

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
  useEffect(() => {
    setTab(fromUrl);
  }, [fromUrl]);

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

const MD_COLUMNS: Record<number, string> = { 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' };

export function DaoTabsList({ tabs }: { tabs: readonly DaoTab[] }) {
  return (
    <TabsList className={`grid w-full grid-cols-2 ${MD_COLUMNS[tabs.length] ?? ''}`}>
      {tabs.map(tab => (
        <TabsTrigger key={tab} value={tab}>
          {DAO_TABS[tab].label}
        </TabsTrigger>
      ))}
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
