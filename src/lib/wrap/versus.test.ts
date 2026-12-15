import { describe, expect, it } from "vitest";
import { computeWrap } from "./compute";
import { activity, commitAt } from "./fixtures";
import { barSplit, compareWraps } from "./versus";

const days = (n: number, count = 1) => Array.from({ length: n }, (_, i) => ({ date: `2026-03-${String(i + 1).padStart(2, "0")}`, count }));

describe("compareWraps", () => {
  const ada = computeWrap(
    activity({
      user: { login: "ada", name: "Ada", avatarUrl: "" },
      totals: { commits: 30, pullRequests: 0, reviews: 0, issues: 0, restricted: 0 },
      calendar: days(10, 3),
      commits: Array.from({ length: 30 }, (_, i) => commitAt(`2026-03-${String((i % 10) + 1).padStart(2, "0")}T23:00`)),
    }),
  );
  const bob = computeWrap(
    activity({
      user: { login: "bob", name: "Bob", avatarUrl: "" },
      totals: { commits: 10, pullRequests: 0, reviews: 0, issues: 0, restricted: 0 },
      calendar: days(10, 1),
      commits: Array.from({ length: 10 }, (_, i) => commitAt(`2026-03-${String(i + 1).padStart(2, "0")}T10:00`)),
    }),
  );
  const v = compareWraps(ada, bob);

  it("scores each stat and names the overall winner", () => {
    const by = Object.fromEntries(v.rows.map((r) => [r.label, r.winner]));
    expect(by.contributions).toBe("a");
    expect(by["active days"]).toBe("tie");
    expect(v.score.a).toBeGreaterThan(v.score.b);
    expect(v.winner).toBe("a");
  });

  it("shows after-hours work without scoring it", () => {
    // Bob works 10am, but 1, 7 and 8 March 2026 fall on weekends: 3 of 10 count as after hours.
    expect(v.context.find((r) => r.label === "after hours")).toMatchObject({ a: 100, b: 30, winner: "tie" });
  });

  it("scores only stats that can include private work, and shows the public-only ones beside them", () => {
    expect(v.rows.map((r) => r.label)).toEqual(["contributions", "longest streak", "active days"]);
    const commits = v.context.find((r) => r.label === "commits");
    expect(commits).toMatchObject({ a: 30, b: 10, winner: "tie", note: "public repos only" });
  });

  it("says whose numbers include private work", () => {
    const carol = computeWrap(
      activity({
        user: { login: "carol", name: "Carol", avatarUrl: "" },
        totals: { commits: 0, pullRequests: 0, reviews: 0, issues: 0, restricted: 400 },
        calendar: days(10, 40),
      }),
    );
    expect(compareWraps(ada, carol).privateWork).toEqual({ a: false, b: true });
  });

  it("calls a dead heat a tie", () => {
    expect(compareWraps(bob, bob).winner).toBe("tie");
  });
});

describe("barSplit", () => {
  it("keeps both sides visible", () => {
    expect(barSplit(0, 0)).toEqual({ a: 50, b: 50 });
    expect(barSplit(1000, 1)).toEqual({ a: 92, b: 8 });
    expect(barSplit(1, 3)).toEqual({ a: 25, b: 75 });
  });
});
