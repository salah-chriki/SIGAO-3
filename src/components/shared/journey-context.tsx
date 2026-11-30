'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { getProjectJourney } from '@/lib/data';
import type { Journey } from '@/lib/follow-up';
import { logger } from '@/lib/logger';

/**
 * The dossier's journey (GET projects/{id}/journey): where it stands, who holds it, since when, and every recorded
 * stage move with its duration. Fetched once per version of the dossier (`version` changes with every save) and shared
 * by the status strip, the stage tracker and the « Historique » tab. `undefined` while loading, `null` if it failed:
 * the screens then fall back to what the history alone says. Outside a provider it is `null`: nothing is coming, so
 * the screens fall back at once instead of waiting.
 */
const JourneyContext = createContext<Journey | null | undefined>(null);

export function JourneyProvider({
  projectId,
  version,
  children,
}: {
  projectId?: string;
  version?: string;
  children: ReactNode;
}) {
  const [journey, setJourney] = useState<Journey | null | undefined>(undefined);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    getProjectJourney(projectId)
      .then(result => {
        if (!cancelled) setJourney(result);
      })
      .catch(error => {
        logger.warn('Journey of the dossier could not be loaded', { projectId, error });
        if (!cancelled) setJourney(null);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, version]);

  // no dossier: nothing is coming
  return <JourneyContext.Provider value={projectId ? journey : null}>{children}</JourneyContext.Provider>;
}

export const useJourney = () => useContext(JourneyContext);
