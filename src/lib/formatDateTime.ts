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

  // Parse date safely
  let parsedDate: Date;
  if (typeof date === "string") {
    // Check if the string already has a timezone indicator (Z or offset like +00:00)
    const hasTimezone = date.endsWith("Z") || date.endsWith("z") || /[+-]\d{2}:?\d{2}$/.test(date);
    const dateString = isUTC && !hasTimezone ? `${date}Z` : date;
    parsedDate = new Date(dateString);
  } else {
    parsedDate = date;
  }

  // Return empty string if date is invalid
  if (isNaN(parsedDate.getTime())) return "";

  // Get local timezone dynamically
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  // Convert to local timezone
  const zonedDate = toZonedTime(parsedDate, timeZone);

  return format(zonedDate, dateFormat, { locale: fr });
}
