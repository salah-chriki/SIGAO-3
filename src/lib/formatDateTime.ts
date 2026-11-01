import { format, parseISO } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';
import { fr } from 'date-fns/locale';

/**
 * Format a datetime string or Date in user's local timezone.
 *
 * @param {Date | string} date - Input date (UTC string or Date object)
 * @param {string} dateFormat - Format string for output
 * @param {boolean} isUTC - Whether the input is in UTC
 * @returns {string} Formatted date string in local timezone
 */
export function formatDateTime(date: Date | string, dateFormat = 'yyyy-MM-dd HH:mm:ss', isUTC = true) {
  if (!date) return '';

  // Parse date safely
  let parsedDate: Date;
  if (typeof date === 'string') {
    // Check if the string already has a timezone indicator (Z or offset like +00:00)
    const hasTimezone = date.endsWith('Z') || date.endsWith('z') || /[+-]\d{2}:?\d{2}$/.test(date);
    const dateString = isUTC && !hasTimezone ? `${date}Z` : date;
    parsedDate = new Date(dateString);
  } else {
    parsedDate = date;
  }

  // Return empty string if date is invalid
  if (isNaN(parsedDate.getTime())) return '';

  // Get local timezone dynamically
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  // Convert to local timezone
  const zonedDate = toZonedTime(parsedDate, timeZone);

  return format(zonedDate, dateFormat, { locale: fr });
}

/**
 * Serialize a calendar date (a day, no time, no timezone) for the API.
 * Reads the local clock fields of the Date so a calendar pick yields the
 * intended day regardless of the user's timezone. Returns "yyyy-MM-dd" or null.
 *
 * Do NOT use .toISOString() here — that shifts to UTC and can change the day.
 * Returns `undefined` for empty/invalid input so the key is simply omitted from
 * the JSON payload (matches the optional shape of the calendar-date fields).
 */
export function toApiDate(date: Date | string | null | undefined): string | undefined {
  if (!date) return undefined;
  const d = typeof date === 'string' ? parseISO(date) : date;
  return isNaN(d.getTime()) ? undefined : format(d, 'yyyy-MM-dd');
}

/**
 * Parse a calendar-date value into a LOCAL Date (no UTC shift), e.g. to
 * pre-fill a date picker. Uses parseISO, which returns local midnight for a
 * date-only string — unlike `new Date("2026-07-01")` which parses as UTC.
 */
export function parseApiDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = typeof value === 'string' ? parseISO(value) : value;
  return isNaN(d.getTime()) ? null : d;
}
