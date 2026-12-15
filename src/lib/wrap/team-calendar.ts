import type { CalendarDay } from "./types";

/** A team member's year at a glance, from their contribution calendar (every day of the year, in order). */
export function calendarSummary(days: CalendarDay[]): { activeDays: number; longestStreak: number; months: number[] } {
  const months = new Array<number>(12).fill(0);
  let activeDays = 0;
  let streak = 0;
  let longestStreak = 0;
  for (const day of days) {
    months[Number(day.date.slice(5, 7)) - 1] += day.count;
    if (day.count > 0) {
      activeDays++;
      longestStreak = Math.max(longestStreak, ++streak);
    } else {
      streak = 0;
    }
  }
  return { activeDays, longestStreak, months };
}

/**
 * Every day from 1 January of `year` to `lastDate` (YYYY-MM-DD), with the counts given and zero
 * elsewhere: streaks need the quiet days too.
 */
export function fullYearCalendar(year: number, lastDate: string, counts: Map<string, number>): CalendarDay[] {
  const days: CalendarDay[] = [];
  for (let d = new Date(Date.UTC(year, 0, 1)); ; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    if (date > lastDate) break;
    days.push({ date, count: counts.get(date) ?? 0 });
  }
  return days;
}
