'use client';

import { useEffect, useState } from 'react';
import { getDelayReport, type DelayReportRow } from '@/lib/data';
import { logger } from '@/lib/logger';

/**
 * The rows of /reports/delais (perf/adr/0002): every project in the user's scope with only what the milestone delay
 * report reads, from /projects/delay-report, instead of the global project list. `loaded` is false until they have
 * arrived (the page shows its skeleton); `failed` is true when the request ended without them.
 */
export function useDelayReport(): { rows: DelayReportRow[]; loaded: boolean; failed: boolean } {
  const [state, setState] = useState({ rows: [] as DelayReportRow[], loaded: false, failed: false });

  useEffect(() => {
    let current = true;
    getDelayReport()
      .then(rows => current && setState({ rows, loaded: true, failed: false }))
      .catch(error => {
        logger.warn('Delay report could not be loaded', error);
        if (current) setState({ rows: [], loaded: false, failed: true });
      });
    return () => {
      current = false;
    };
  }, []);

  return state;
}
