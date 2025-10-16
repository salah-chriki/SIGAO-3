import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { fr } from "date-fns/locale";

/**
 * Format a datetime string or Date in user's local timezone.
 *
 * @param {Date | string} date - Input date (UTC string or Date object)
 * @param {string} dateFormat - Format string for output
 * @param {boolean} isUTC - Whether the input is in UTC
 * @returns {string} Formatted date string in local timezone
 */
export function formatDateTime(date: Date | string, dateFormat = "yyyy-MM-dd HH:mm:ss", isUTC = true) {
  if (!date) return "";

  // Parse date
  const parsedDate = typeof date === "string" ? new Date(date + (isUTC ? "Z" : "")) : date;

  // Get local timezone dynamically
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  // Convert to local timezone
  const zonedDate = toZonedTime(parsedDate, timeZone);

  return format(zonedDate, dateFormat, {locale: fr});
}
