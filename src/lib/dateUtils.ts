/**
 * Date utilities for consistent CET/Berlin timezone handling.
 * All dates are stored at noon CET to avoid timezone edge cases.
 */

/**
 * Gets Berlin's current UTC offset in hours (1 for CET, 2 for CEST)
 */
function getBerlinOffset(date: Date): number {
  const utcDate = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
  const berlinDate = new Date(date.toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
  return Math.round((berlinDate.getTime() - utcDate.getTime()) / (1000 * 60 * 60));
}

/**
 * Checks if a specific date is in DST (CEST) for Berlin timezone.
 */
function checkBerlinDST(year: number, month: number, day: number): boolean {
  const testDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return getBerlinOffset(testDate) === 2;
}

/**
 * Converts a Date to an ISO string at noon in Europe/Berlin timezone.
 * This avoids midnight edge cases when converting between timezones.
 */
export function dateToNoonCET(date: Date): string {
  // Get date components in Berlin timezone using YYYY-MM-DD format
  const berlinDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
  
  // Check if Berlin is currently in DST (CEST = +02:00) or standard time (CET = +01:00)
  const isDST = getBerlinOffset(date) === 2;
  const offset = isDST ? '+02:00' : '+01:00';
  
  // Create ISO string at noon Berlin time
  return `${berlinDate}T12:00:00${offset}`;
}

/**
 * Returns today's date at noon CET.
 */
export function todayNoonCET(): string {
  return dateToNoonCET(new Date());
}

/**
 * Gets today's date components in CET timezone.
 * Useful for calculating "current week", "last 7 days", etc.
 */
export function getTodayCET(): { year: number; month: number; day: number; dayOfWeek: number } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short'
  }).formatToParts(now);
  
  const year = parseInt(parts.find(p => p.type === 'year')?.value || '0');
  const month = parseInt(parts.find(p => p.type === 'month')?.value || '0');
  const day = parseInt(parts.find(p => p.type === 'day')?.value || '0');
  
  // Get day of week (0=Sunday to 6=Saturday)
  const weekdayMap: Record<string, number> = { 'Sun': 0, 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5, 'Sat': 6 };
  const weekday = parts.find(p => p.type === 'weekday')?.value || 'Mon';
  const dayOfWeek = weekdayMap[weekday] ?? 1;
  
  return { year, month, day, dayOfWeek };
}

/**
 * Creates a Date object representing a specific date at noon CET.
 * Use this when creating filter dates to ensure consistent timezone handling.
 * 
 * @param year - Full year (e.g., 2026)
 * @param month - Month (1-12)
 * @param day - Day of month (1-31)
 * @returns Date object at noon Berlin time
 */
export function createDateAtNoonCET(year: number, month: number, day: number): Date {
  // Handle month boundaries - create a temp date for day calculation
  const tempDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const adjustedYear = tempDate.getUTCFullYear();
  const adjustedMonth = tempDate.getUTCMonth() + 1;
  const adjustedDay = tempDate.getUTCDate();
  
  // Check if Berlin is in DST for this specific date
  const isDST = checkBerlinDST(adjustedYear, adjustedMonth, adjustedDay);
  const offset = isDST ? '+02:00' : '+01:00';
  const isoString = `${adjustedYear}-${String(adjustedMonth).padStart(2, '0')}-${String(adjustedDay).padStart(2, '0')}T12:00:00${offset}`;
  return new Date(isoString);
}

/**
 * Gets the Monday of the current week in CET.
 */
export function getMondayOfCurrentWeekCET(): Date {
  const { year, month, day, dayOfWeek } = getTodayCET();
  const daysToSubtract = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  return createDateAtNoonCET(year, month, day - daysToSubtract);
}

/**
 * Gets a date N days ago from today in CET.
 */
export function getDaysAgoCET(daysAgo: number): Date {
  const { year, month, day } = getTodayCET();
  return createDateAtNoonCET(year, month, day - daysAgo);
}

/**
 * Formats an ISO date string for display in CET timezone.
 * Supports common format patterns.
 * 
 * @param isoString - The ISO date string to format
 * @param formatStr - Format pattern:
 *   - "dd.MM.yyyy" (default) - 25.01.2025
 *   - "dd.MM.yy" - 25.01.25
 *   - "EEE, dd.MM.yyyy" - Mon, 25.01.2025
 *   - "MMM dd, yyyy" - Jan 25, 2025
 */
export function formatDateCET(
  isoString: string | null | undefined, 
  formatStr: string = "dd.MM.yyyy"
): string {
  if (!isoString) return "";
  
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return "";
  
  // Get date parts in Berlin timezone
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    weekday: 'short'
  }).formatToParts(date);
  
  const partMap: Record<string, string> = {};
  parts.forEach(p => {
    partMap[p.type] = p.value;
  });
  
  const day = partMap.day || "";
  const month = partMap.month || "";
  const year = partMap.year || "";
  const weekday = partMap.weekday || "";
  
  // Get month name for "MMM" format
  const monthName = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin',
    month: 'short'
  }).format(date);
  
  switch (formatStr) {
    case "dd.MM.yyyy":
      return `${day}.${month}.${year}`;
    case "dd.MM.yy":
      return `${day}.${month}.${year.slice(-2)}`;
    case "EEE, dd.MM.yyyy":
      return `${weekday}, ${day}.${month}.${year}`;
    case "MMM dd, yyyy":
      return `${monthName} ${day}, ${year}`;
    default:
      return `${day}.${month}.${year}`;
  }
}

/**
 * Formats time in CET timezone.
 * 
 * @param isoString - The ISO date string to format
 * @returns Time in HH:mm format
 */
export function formatTimeCET(isoString: string | null | undefined): string {
  if (!isoString) return "";
  
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return "";
  
  return date.toLocaleTimeString('en-GB', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Gets the date string (YYYY-MM-DD) in CET timezone.
 * Useful for date comparisons that should be timezone-aware.
 */
export function getDateInCET(isoString: string | Date): string {
  const date = typeof isoString === 'string' ? new Date(isoString) : isoString;
  if (isNaN(date.getTime())) return "";
  
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

/**
 * Compares if a timestamp falls on or after a given date (in CET).
 * This compares the DATE portion only, ignoring time.
 */
export function isDateOnOrAfterCET(timestamp: string, compareDate: Date): boolean {
  const timestampDateCET = getDateInCET(timestamp);
  const compareDateCET = getDateInCET(compareDate);
  return timestampDateCET >= compareDateCET;
}

/**
 * Compares if a timestamp falls on or before a given date (in CET).
 * This compares the DATE portion only, ignoring time.
 */
export function isDateOnOrBeforeCET(timestamp: string, compareDate: Date): boolean {
  const timestampDateCET = getDateInCET(timestamp);
  const compareDateCET = getDateInCET(compareDate);
  return timestampDateCET <= compareDateCET;
}
