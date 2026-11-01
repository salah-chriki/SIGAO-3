import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { HistoryEvent } from '@/lib/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function completePreviousStage(history: HistoryEvent[], endDate: Date): HistoryEvent[] {
  if (history.length === 0) return history;

  const newHistory = [...history];
  const lastEvent = newHistory[newHistory.length - 1];

  if (lastEvent && !lastEvent.endDate) {
    lastEvent.endDate = endDate;
  }

  return newHistory;
}
