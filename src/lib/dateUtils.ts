import type { Weekday } from '../types/domain';

const MS_PER_DAY = 86_400_000;

/** Formats a Date into local YYYY-MM-DD without UTC conversion. */
export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const LOCAL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Returns true when value is a strict YYYY-MM-DD string representing a real calendar date. */
export function isValidLocalDateString(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const match = LOCAL_DATE_REGEX.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/** Parses a YYYY-MM-DD string into a Date at local midnight. */
export function parseLocalDate(dateStr: string): Date {
  if (!isValidLocalDateString(dateStr)) {
    throw new Error(`Invalid local date string: "${dateStr}"`);
  }
  const match = LOCAL_DATE_REGEX.exec(dateStr)!;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(year, month - 1, day);
}

/** Returns the weekday index (0 = Sunday .. 6 = Saturday) for a local YYYY-MM-DD string. */
export function getWeekday(dateStr: string): Weekday {
  return parseLocalDate(dateStr).getDay() as Weekday;
}

/** Adds (or subtracts) calendar days in local time and returns YYYY-MM-DD. */
export function addDays(dateStr: string, days: number): string {
  const date = parseLocalDate(dateStr);
  date.setDate(date.getDate() + days);
  return toLocalDateString(date);
}

/** Returns the Monday (YYYY-MM-DD) of the ISO week containing dateStr. */
export function getIsoWeekMonday(dateStr: string): string {
  const day = getWeekday(dateStr);
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  return addDays(dateStr, offsetToMonday);
}

/** Returns whole calendar days from fromDateStr to toDateStr (DST-safe). */
export function diffDays(fromDateStr: string, toDateStr: string): number {
  const from = parseLocalDate(fromDateStr);
  const to = parseLocalDate(toDateStr);
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  const days = Math.round((toUtc - fromUtc) / MS_PER_DAY);
  return days === 0 ? 0 : days;
}

/** Returns whole ISO weeks between two dates normalized to their ISO Mondays. */
export function diffWeeks(fromMondayStr: string, toMondayStr: string): number {
  const fromMonday = getIsoWeekMonday(fromMondayStr);
  const toMonday = getIsoWeekMonday(toMondayStr);
  const weeks = Math.round(diffDays(fromMonday, toMonday) / 7);
  return weeks === 0 ? 0 : weeks;
}

/** Returns the 1-based training week number relative to startDateStr's ISO week. */
export function getCurrentWeekNumber(
  startDateStr: string,
  todayStr: string,
): number {
  return Math.max(1, diffWeeks(startDateStr, todayStr) + 1);
}
