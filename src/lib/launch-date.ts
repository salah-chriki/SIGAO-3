import type { Project } from '@/lib/types';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';

export interface ProjectLaunchDateInfo {
  launchDate: Date | null;
  fromCeValidation: boolean;
}

function toLocalDate(value?: Date | string): Date | null {
  if (!value) return null;

  const parsedDate = new Date(formatDateTime(value));
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

export function getProjectLaunchDate(project: Pick<Project, 'history' | 'dao'>): Date | null {
  return getProjectLaunchDateInfo(project).launchDate;
}

export function getProjectLaunchDateInfo(project: Pick<Project, 'history' | 'dao'>): ProjectLaunchDateInfo {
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
