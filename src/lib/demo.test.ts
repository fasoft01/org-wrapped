import { describe, expect, it } from "vitest";
import { demoActivity } from "./demo";
import { computeWrap } from "./wrap";

describe("demo wrap", () => {
  const wrap = computeWrap(demoActivity(2026), { today: "2026-12-31" });

  it("is deterministic", () => {
    expect(computeWrap(demoActivity(2026), { today: "2026-12-31" })).toEqual(wrap);
  });

  it("fills every card", () => {
    expect(wrap.totals.commits).toBeGreaterThan(500);
    expect(wrap.time.peakHour).not.toBeNull();
    expect(wrap.time.afterHoursShare).toBeGreaterThan(0.1);
    expect(wrap.calendar.longestStreak?.days).toBeGreaterThan(3);
    expect(wrap.pullRequests.merged).toBeGreaterThan(0);
    expect(wrap.reviews.peopleHelped).toBe(7);
    expect(wrap.nickname.id).toBe("night-owl");
    expect(wrap.badges.length).toBeGreaterThanOrEqual(3);
    expect(wrap.shipping?.productionCommits).toBeGreaterThan(0);
    expect(wrap.unmerged.branches).toHaveLength(3);
  });
});
