import type { Wrap } from "./types";

export type Side = "a" | "b" | "tie";

export interface VersusRow {
  label: string;
  a: number;
  b: number;
  /** How to print a value. */
  unit: "count" | "percent";
  winner: Side;
}

export interface Versus {
  rows: VersusRow[];
  score: { a: number; b: number };
  winner: Side;
}

const row = (label: string, a: number, b: number, unit: VersusRow["unit"] = "count"): VersusRow => ({
  label,
  a,
  b,
  unit,
  winner: a === b ? "tie" : a > b ? "a" : "b",
});

/**
 * Two years side by side. Contributions lead because they are the fairest
 * total (they include private work a profile chooses to show); the rest are
 * the stats people argue about. After-hours share is shown, not scored:
 * working late isn't something to win.
 */
export function compareWraps(a: Wrap, b: Wrap): Versus & { context: VersusRow[] } {
  const rows = [
    row("contributions", a.totals.contributions, b.totals.contributions),
    row("commits", a.totals.commits, b.totals.commits),
    row("PRs merged", a.pullRequests.merged, b.pullRequests.merged),
    row("reviews for others", a.reviews.forOthers, b.reviews.forOthers),
    row("longest streak", a.calendar.longestStreak?.days ?? 0, b.calendar.longestStreak?.days ?? 0),
    row("active days", a.calendar.activeDays, b.calendar.activeDays),
    row("stars earned", a.recognition?.stars ?? 0, b.recognition?.stars ?? 0),
  ];
  const score = {
    a: rows.filter((r) => r.winner === "a").length,
    b: rows.filter((r) => r.winner === "b").length,
  };
  const context = [row("after hours", Math.round(a.time.afterHoursShare * 100), Math.round(b.time.afterHoursShare * 100), "percent")].map(
    (r) => ({ ...r, winner: "tie" as const }),
  );
  return { rows, score, winner: score.a === score.b ? "tie" : score.a > score.b ? "a" : "b", context };
}

/** Share of the bar each side gets, never fully empty so both stay visible. */
export function barSplit(a: number, b: number): { a: number; b: number } {
  if (a + b === 0) return { a: 50, b: 50 };
  const share = Math.min(92, Math.max(8, (a / (a + b)) * 100));
  return { a: share, b: 100 - share };
}
