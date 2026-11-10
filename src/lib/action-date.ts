import { endOfDay, startOfDay } from 'date-fns';

/**
 * Bounds for the "date de l'action" a user picks when recording a decision (audit R16).
 *
 * A decision can't be dated in the future, nor before the dossier's latest recorded action: the server
 * refuses both (ProjectHistoryService), and the calendars grey them out so the user can't pick them.
 * A legacy dossier whose last action was future-dated still allows today.
 */
export function actionDateDisabled(lastActionDate: Date | undefined) {
  const floor = actionDateFloor(lastActionDate);
  const ceiling = endOfDay(new Date());
  return (date: Date) => date < floor || date > ceiling;
}

/** The earliest allowed action date: the day of the latest recorded action (today if that one is in the future). */
export function actionDateFloor(lastActionDate: Date | undefined): Date {
  const today = new Date();
  return lastActionDate && lastActionDate < today ? startOfDay(lastActionDate) : startOfDay(today);
}

/** Default for a new action-date picker: today (the latest allowed date). */
export function defaultActionDate(): Date {
  return new Date();
}
