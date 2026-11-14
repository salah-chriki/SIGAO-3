import { HISTORY_ACTION_DISPLAY_NAMES, HISTORY_ACTIONS } from '@/lib/organization';

/** The action's display name ("Jugement définitif"), with any free text the code carries kept after it */
export function actionLabel(action: string) {
  const [first, ...rest] = action.split(' ');
  const display = HISTORY_ACTION_DISPLAY_NAMES[first as keyof typeof HISTORY_ACTIONS] || first;
  const text = rest.length > 0 ? `${display} ${rest.join(' ')}` : display;
  const trimmed = text.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}
