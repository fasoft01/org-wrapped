import type { WorkSchedule } from "./types";

export interface LocalMoment {
  /** YYYY-MM-DD in the author's local calendar. */
  date: string;
  hour: number;
  minute: number;
  /** ISO weekday, 1 = Monday ... 7 = Sunday. */
  weekday: number;
}

const GIT_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

/**
 * Reads the wall-clock time the author saw when they committed.
 *
 * Git keeps the author's UTC offset next to every timestamp and GitHub's
 * `GitTimestamp` returns it untouched, so the digits before the offset are
 * already local time. Converting through `Date` would shift them into the
 * server's timezone, which is exactly the bug that makes a 9pm commit in
 * Harare look like office hours in UTC.
 */
export function parseLocalMoment(timestamp: string): LocalMoment | null {
  const match = GIT_TIMESTAMP.exec(timestamp);
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const hour = Number(hh);
  const minute = Number(mm);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  return { date: `${y}-${m}-${d}`, hour, minute, weekday: isoWeekday(year, month, day) };
}

/** ISO weekday for a calendar date, independent of any timezone. */
export function isoWeekday(year: number, month: number, day: number): number {
  const sundayBased = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return sundayBased === 0 ? 7 : sundayBased;
}

export function isWeekend(moment: LocalMoment, schedule: WorkSchedule): boolean {
  return !schedule.workDays.includes(moment.weekday);
}

export function isAfterHours(moment: LocalMoment, schedule: WorkSchedule): boolean {
  if (isWeekend(moment, schedule)) return true;
  return moment.hour < schedule.startHour || moment.hour >= schedule.endHour;
}

/** 22:00-04:59, the hours nobody plans to be coding. */
export function isLateNight(moment: LocalMoment): boolean {
  return moment.hour >= 22 || moment.hour < 5;
}

/** 05:00-07:59. */
export function isEarlyMorning(moment: LocalMoment): boolean {
  return moment.hour >= 5 && moment.hour < 8;
}

/**
 * How "late" a moment feels, so 03:00 outranks 23:00 and 23:00 outranks 21:00.
 * The day is rotated to start at 05:00: everything before dawn counts as the
 * end of the previous night.
 */
export function lateness(moment: LocalMoment): number {
  return ((moment.hour - 5 + 24) % 24) * 60 + moment.minute;
}

export function formatClock(hour: number, minute = 0): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Whole days between two YYYY-MM-DD dates (b - a). */
export function daysBetween(a: string, b: string): number {
  const toUtc = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}
