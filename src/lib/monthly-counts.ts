import { format, startOfMonth, subMonths } from 'date-fns';
import { fr } from 'date-fns/locale';

export interface MonthCount {
  /** « déc. 2026 » */
  label: string;
  value: number;
}

/**
 * How many dates fall in each of the last `months` calendar months, oldest first and ending with the month of `now`.
 * Null when no date is usable (an API that does not send them), so the caller can leave the chart out.
 */
export function monthlyCounts(dates: (string | null | undefined)[], now: Date, months = 12): MonthCount[] | null {
  const counts = new Map<string, number>();
  for (const value of dates) {
    const date = value ? new Date(value) : null;
    // .NET's default date (year 1) stands for « not recorded »
    if (!date || Number.isNaN(date.getTime()) || date.getFullYear() < 2000) continue;
    const key = format(date, 'yyyy-MM');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (counts.size === 0) return null;
  return Array.from({ length: months }, (_, i) => {
    const month = subMonths(startOfMonth(now), months - 1 - i);
    return { label: format(month, 'MMM yyyy', { locale: fr }), value: counts.get(format(month, 'yyyy-MM')) ?? 0 };
  });
}

/** How many units one dot stands for (1, 2, 5, 10, 20…), so the highest column fits in `rows` dots. */
export function unitsPerDot(max: number, rows: number): number {
  for (let magnitude = 1; ; magnitude *= 10) {
    for (const step of [1, 2, 5]) if (step * magnitude * rows >= max) return step * magnitude;
  }
}
