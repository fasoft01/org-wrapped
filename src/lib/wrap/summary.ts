import { providerWords } from "../provider";
import type { Wrap } from "./types";

const MONTH_NAMES_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface SummaryStat {
  value: string;
  label: string;
}

const fmt = (n: number) => n.toLocaleString("en");

/**
 * The six stats on the summary and share card. Each candidate only counts when
 * it is both known and worth showing, so someone whose year was mostly in
 * private repos gets their streaks and private totals, not a row of zeros.
 */
export function summaryStats(w: Wrap, slots = 6): SummaryStat[] {
  const timed = w.time.sampleSize >= 20;
  const candidates: (SummaryStat | false)[] = [
    { value: fmt(w.headline.value), label: w.headline.label },
    w.pullRequests.merged > 0 && { value: fmt(w.pullRequests.merged), label: providerWords("PRs merged", w.provider) },
    w.reviews.forOthers > 0 && { value: fmt(w.reviews.forOthers), label: "reviews for others" },
    (w.recognition?.stars ?? 0) > 0 && { value: fmt(w.recognition!.stars), label: "stars earned" },
    timed && { value: `${Math.round(w.time.afterHoursShare * 100)}%`, label: "after hours" },
    (w.calendar.longestStreak?.days ?? 0) > 1 && { value: String(w.calendar.longestStreak!.days), label: "day streak" },
    w.calendar.activeDays > 0 && { value: fmt(w.calendar.activeDays), label: "active days" },
    w.restricted > 0 && !w.headline.includesPrivate && { value: fmt(w.restricted), label: "private contributions" },
    timed && w.time.peakHour !== null && { value: `${String(w.time.peakHour).padStart(2, "0")}:00`, label: "power hour" },
    w.calendar.busiestMonth !== null && { value: MONTH_NAMES_SHORT[w.calendar.busiestMonth], label: "busiest month" },
    w.restricted > 0 && w.headline.includesPrivate && { value: fmt(w.restricted), label: providerWords("in private repos", w.provider) },
    w.calendar.activeMonths > 0 && { value: String(w.calendar.activeMonths), label: "active months" },
    (w.recognition?.followers ?? 0) > 0 && { value: fmt(w.recognition!.followers), label: "followers" },
  ];
  return candidates.filter((c): c is SummaryStat => Boolean(c)).slice(0, slots);
}
