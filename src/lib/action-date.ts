import { endOfDay, startOfDay } from 'date-fns';

/**
 * Bounds for the "date de l'action" a user picks when recording a decision (audit R16).
 *
 * A decision can't be dated in the future, nor before the dossier's latest recorded action: the server
 * refuses both (ProjectHistoryService), and the calendars grey them out so the user can't pick them.
 * A legacy dossier whose last action was future-dated still allows today.
 */
export function actionDateDisabled(lastActionDate: Date | undefined) {
  const today = new Date();
  const floor = lastActionDate && lastActionDate < today ? startOfDay(lastActionDate) : startOfDay(today);
  const ceiling = endOfDay(today);
  return (date: Date) => date < floor || date > ceiling;
}

/** Default for a new action-date picker: today (the latest allowed date). */
export function defaultActionDate(): Date {
  return new Date();
}
