import { describe, expect, it } from "vitest";
import {
  boardRows,
  computeResults,
  gapToNextPlace,
  isCode,
  newCode,
  ordinal,
  parseCreate,
  parseExtend,
  pickAwards,
  rankSprint,
  rankYear,
  sprintScore,
  type Player,
  type Showdown,
} from "./logic";

const player = (login: string, stats: Partial<Player["stats"]> = {}, joinedAt = 0): Player => ({
  login,
  name: login,
  avatarUrl: "",
  joinedAt,
  nickname: { title: "Midnight Committer", blurb: "" },
  stats: {
    contributions: 0,
    longestStreak: 0,
    activeDays: 0,
    afterHoursShare: 0,
    reviewsForOthers: 0,
    pullRequestsMerged: 0,
    privateWork: false,
    ...stats,
  },
});

const NOW = Date.parse("2026-12-15T10:00:00Z");

describe("codes", () => {
  it("are six readable characters", () => {
    const code = newCode();
    expect(isCode(code)).toBe(true);
    expect(isCode("ABC1OI")).toBe(false);
    expect(isCode("abcdef")).toBe(false);
  });
});

describe("parseCreate", () => {
  it("accepts a name, a mode and a preset length", () => {
    expect(parseCreate({ name: "  Harare   Flutter Devs ", mode: "sprint", duration: "3h" }, NOW)).toEqual({
      ok: true,
      name: "Harare Flutter Devs",
      mode: "sprint",
      endsAt: NOW + 3 * 3_600_000,
      visibility: "public",
    });
    expect(parseCreate({ name: "Team only", mode: "year", duration: "1h", visibility: "private" }, NOW)).toMatchObject({
      visibility: "private",
    });
  });

  it("accepts a custom end between 15 minutes and 30 days away", () => {
    const endsAt = "2026-12-20T18:00:00Z";
    expect(parseCreate({ name: "Week", mode: "year", duration: "custom", endsAt }, NOW)).toMatchObject({
      ok: true,
      endsAt: Date.parse(endsAt),
    });
    expect(parseCreate({ name: "Soon", mode: "year", duration: "custom", endsAt: "2026-12-15T10:05:00Z" }, NOW).ok).toBe(false);
    expect(parseCreate({ name: "Far", mode: "year", duration: "custom", endsAt: "2027-03-01T00:00:00Z" }, NOW).ok).toBe(false);
  });

  it("offers 30 minutes to 7 days", () => {
    for (const [duration, hours] of [
      ["30m", 0.5],
      ["1h", 1],
      ["2h", 2],
      ["24h", 24],
      ["7d", 168],
    ] as const) {
      expect(parseCreate({ name: "Quick one", mode: "sprint", duration }, NOW)).toMatchObject({
        ok: true,
        endsAt: NOW + hours * 3_600_000,
      });
    }
  });

  it("refuses a missing name or mode", () => {
    expect(parseCreate({ name: "x", mode: "year", duration: "3h" }, NOW).ok).toBe(false);
    expect(parseCreate({ name: "Fine name", mode: "nope", duration: "3h" }, NOW).ok).toBe(false);
  });
});

describe("parseExtend", () => {
  const running = { startsAt: NOW - 3_600_000, endsAt: NOW + 3_600_000 };

  it("moves the reveal later by a preset or to a picked time", () => {
    expect(parseExtend(running, { by: "30m" }, NOW)).toEqual({ ok: true, endsAt: running.endsAt + 1_800_000 });
    expect(parseExtend(running, { by: "24h" }, NOW)).toEqual({ ok: true, endsAt: running.endsAt + 86_400_000 });
    expect(parseExtend(running, { endsAt: "2026-12-16T09:00:00Z" }, NOW)).toEqual({ ok: true, endsAt: Date.parse("2026-12-16T09:00:00Z") });
  });

  it("refuses an earlier time, a finished showdown, or more than 30 days in all", () => {
    expect(parseExtend(running, { endsAt: "2026-12-15T10:30:00Z" }, NOW).ok).toBe(false);
    expect(parseExtend(running, { by: "1h" }, running.endsAt).ok).toBe(false);
    expect(parseExtend(running, { endsAt: "2027-01-20T00:00:00Z" }, NOW).ok).toBe(false);
    expect(parseExtend(running, { by: "2y" }, NOW).ok).toBe(false);
  });
});

describe("rankYear", () => {
  it("ranks by contributions, then streak, then active days, and shares places on a tie", () => {
    const ranking = rankYear([
      player("ada", { contributions: 500, longestStreak: 9 }),
      player("bob", { contributions: 900 }),
      player("cy", { contributions: 500, longestStreak: 9 }, 1),
      player("di", { contributions: 500, longestStreak: 3 }),
    ]);
    expect(ranking.map((p) => [p.login, p.place])).toEqual([
      ["bob", 1],
      ["ada", 2],
      ["cy", 2],
      ["di", 4],
    ]);
    expect(ranking[0].score).toBe(900);
  });
});

describe("sprintScore", () => {
  const from = Date.parse("2026-12-15T10:00:00Z");
  const to = Date.parse("2026-12-15T13:00:00Z");

  it("counts only the window: commits, pull requests opened and reviews", () => {
    const score = sprintScore(
      [
        { type: "PushEvent", created_at: "2026-12-15T10:30:00Z", payload: { size: 4 } },
        { type: "PushEvent", created_at: "2026-12-15T11:00:00Z", payload: { size: 250 } },
        { type: "PushEvent", created_at: "2026-12-15T11:30:00Z", payload: {} },
        { type: "PullRequestEvent", created_at: "2026-12-15T12:00:00Z", payload: { action: "opened" } },
        { type: "PullRequestEvent", created_at: "2026-12-15T12:10:00Z", payload: { action: "closed" } },
        { type: "PullRequestReviewEvent", created_at: "2026-12-15T12:20:00Z" },
        { type: "PushEvent", created_at: "2026-12-15T09:59:00Z", payload: { size: 9 } },
        { type: "PushEvent", created_at: "2026-12-15T13:01:00Z", payload: { size: 9 } },
      ],
      from,
      to,
    );
    // 4 + 20 (one giant push is capped) + 1 (no size reported) commits, 1 PR, 1 review.
    expect(score).toEqual({ commits: 25, pullRequests: 1, reviews: 1, points: 25 + 3 + 2 });
  });

  it("ranks a sprint by points", () => {
    const scores = new Map([
      ["ada", { commits: 3, pullRequests: 0, reviews: 0, points: 3 }],
      ["bob", { commits: 0, pullRequests: 2, reviews: 0, points: 6 }],
    ]);
    const ranking = rankSprint([player("ada"), player("bob"), player("cy")], scores);
    expect(ranking.map((p) => [p.login, p.place, p.score])).toEqual([
      ["bob", 1, 6],
      ["ada", 2, 3],
      ["cy", 3, 0],
    ]);
  });
});

describe("awards", () => {
  it("go to whoever leads each side prize, and are skipped when nobody scored", () => {
    const ranking = rankYear([
      player("ada", { contributions: 10, afterHoursShare: 0.7, longestStreak: 4 }),
      player("bob", { contributions: 20, reviewsForOthers: 12, longestStreak: 9 }),
    ]);
    const awards = Object.fromEntries(pickAwards(ranking).map((a) => [a.id, a.login]));
    expect(awards).toEqual({ "night-owl": "ada", streak: "bob", reviewer: "bob" });
  });
});

describe("computeResults", () => {
  it("uses the mode the showdown was made with", () => {
    const showdown = { mode: "year" } as Showdown;
    const results = computeResults(showdown, [player("ada", { contributions: 3 })], null, NOW);
    expect(results.ranking[0]).toMatchObject({ login: "ada", place: 1, score: 3, sprint: null });
    expect(results.computedAt).toBe(NOW);
  });
});

describe("ordinal", () => {
  it("reads like English", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "101st",
    ]);
  });
});

describe("boardRows", () => {
  const ranking = rankYear(Array.from({ length: 40 }, (_, i) => player(`p${i + 1}`, { contributions: 1000 - i })));
  const shape = (rows: ReturnType<typeof boardRows>) => rows.map((r) => (r.kind === "gap" ? `…${r.hidden}` : r.player.place));

  it("shows the top 10, then the rows around me, with gaps for the rest", () => {
    expect(shape(boardRows(ranking, "p27"))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, "…14", 25, 26, 27, 28, 29, "…11"]);
  });

  it("doesn't hide a single row between two shown ones", () => {
    expect(shape(boardRows(ranking, "p13"))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, "…25"]);
  });

  it("shows only the top when I'm not on the board", () => {
    expect(shape(boardRows(ranking, null))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, "…30"]);
  });
});

describe("gapToNextPlace", () => {
  it("says who to catch and by how much", () => {
    const ranking = rankYear([player("a", { contributions: 90 }), player("b", { contributions: 90 }), player("c", { contributions: 70 })]);
    expect(gapToNextPlace(ranking, "c")).toEqual({ place: 1, behind: 20, login: "b" });
    expect(gapToNextPlace(ranking, "a")).toBeNull();
    expect(gapToNextPlace(ranking, "b")).toBeNull();
  });
});
