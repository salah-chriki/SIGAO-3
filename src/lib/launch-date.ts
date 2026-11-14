import type { HistoryEvent } from '@/lib/types';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { parseApiDate } from '@/lib/formatDateTime';

export interface ProjectLaunchDateInfo {
  launchDate: Date | null;
  fromCeValidation: boolean;
}

function toLocalDate(value?: Date | string): Date | null {
  return parseApiDate(value);
}

/** What the launch date is read from: a project, or a row of the delay report shaped like one */
export interface LaunchDateSource {
  history?: Pick<HistoryEvent, 'action' | 'timestamp' | 'actionDate'>[];
  dao: { expectedLaunchDate?: Date | string };
}

export function getProjectLaunchDate(project: LaunchDateSource): Date | null {
  return getProjectLaunchDateInfo(project).launchDate;
}

export function getProjectLaunchDateInfo(project: LaunchDateSource): ProjectLaunchDateInfo {
  const latestDaoValidatedCeEvent = (project.history || [])
    .filter(event => event.action.includes(HISTORY_ACTIONS.DAO_VALIDATED_CE))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];

  if (latestDaoValidatedCeEvent) {
    const launchDateFromHistory = toLocalDate(latestDaoValidatedCeEvent.actionDate);
    if (launchDateFromHistory) {
      return {
        launchDate: launchDateFromHistory,
        fromCeValidation: true,
      };
    }
  }

  return {
    launchDate: toLocalDate(project.dao.expectedLaunchDate),
    fromCeValidation: false,
  };
}
