import type { Wrap } from "./types";

export type Side = "a" | "b" | "tie";

export interface VersusRow {
  label: string;
  a: number;
  b: number;
  /** How to print a value. */
  unit: "count" | "percent";
  winner: Side;
  /** Why an unscored row isn't scored, shown beside its label. */
  note?: string;
}

export interface Versus {
  rows: VersusRow[];
  score: { a: number; b: number };
  winner: Side;
  /** Whether each side's numbers include private work (GitHub only shares it when the person opts in). */
  privateWork: { a: boolean; b: boolean };
}

const row = (label: string, a: number, b: number, unit: VersusRow["unit"] = "count"): VersusRow => ({
  label,
  a,
  b,
  unit,
  winner: a === b ? "tie" : a > b ? "a" : "b",
});

/** Whether GitHub counted private work in this person's public numbers. */
export const showsPrivateWork = (w: Wrap) => w.restricted > 0;

/**
 * Two years side by side, scored only on what can include private work: contributions, streak and
 * active days come from the contribution calendar, which counts private repos once a person shows
 * them on their profile. Commits, PRs, reviews and stars only ever see public repos, so scoring them
 * would hand the match to whoever works in the open: they're shown, not scored. So is after-hours
 * share: working late isn't something to win.
 */
export function compareWraps(a: Wrap, b: Wrap): Versus & { context: VersusRow[] } {
  const rows = [
    row("contributions", a.totals.contributions, b.totals.contributions),
    row("longest streak", a.calendar.longestStreak?.days ?? 0, b.calendar.longestStreak?.days ?? 0),
    row("active days", a.calendar.activeDays, b.calendar.activeDays),
  ];
  const publicOnly = (r: VersusRow): VersusRow => ({ ...r, winner: "tie", note: "public repos only" });
  const score = {
    a: rows.filter((r) => r.winner === "a").length,
    b: rows.filter((r) => r.winner === "b").length,
  };
  const context = [
    publicOnly(row("commits", a.totals.commits, b.totals.commits)),
    publicOnly(row("PRs merged", a.pullRequests.merged, b.pullRequests.merged)),
    publicOnly(row("reviews for others", a.reviews.forOthers, b.reviews.forOthers)),
    publicOnly(row("stars earned", a.recognition?.stars ?? 0, b.recognition?.stars ?? 0)),
    {
      ...row("after hours", Math.round(a.time.afterHoursShare * 100), Math.round(b.time.afterHoursShare * 100), "percent"),
      winner: "tie" as const,
      note: "not scored",
    },
  ];
  return {
    rows,
    score,
    winner: score.a === score.b ? "tie" : score.a > score.b ? "a" : "b",
    context,
    privateWork: { a: showsPrivateWork(a), b: showsPrivateWork(b) },
  };
}

/** Share of the bar each side gets, never fully empty so both stay visible. */
export function barSplit(a: number, b: number): { a: number; b: number } {
  if (a + b === 0) return { a: 50, b: 50 };
  const share = Math.min(92, Math.max(8, (a / (a + b)) * 100));
  return { a: share, b: 100 - share };
}
