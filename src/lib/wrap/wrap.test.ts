import { describe, expect, it } from "vitest";
import { classifyCommit, stripConventionalPrefix } from "./commits";
import { computeWrap } from "./compute";
import { summaryStats } from "./summary";
import { activity, commitAt } from "./fixtures";
import { isAfterHours, isoWeekday, parseLocalMoment } from "./time";
import { DEFAULT_SCHEDULE, type CalendarDay } from "./types";

describe("parseLocalMoment", () => {
  it("keeps the author's wall-clock time instead of converting to UTC", () => {
    expect(parseLocalMoment("2026-03-11T21:05:33+02:00")).toEqual({ date: "2026-03-11", hour: 21, minute: 5, weekday: 3 });
    expect(parseLocalMoment("2026-03-11T23:30:00-05:00")?.hour).toBe(23);
  });

  it("rejects malformed timestamps", () => {
    expect(parseLocalMoment("yesterday")).toBeNull();
    expect(parseLocalMoment("2026-13-01T10:00:00Z")).toBeNull();
  });

  it("computes ISO weekdays without depending on the server timezone", () => {
    expect(isoWeekday(2026, 12, 13)).toBe(7); // Sunday
    expect(isoWeekday(2026, 12, 14)).toBe(1); // Monday
  });
});

describe("isAfterHours", () => {
  const at = (s: string) => parseLocalMoment(`${s}:00+02:00`)!;
  it("treats weekday office hours as working time", () => {
    expect(isAfterHours(at("2026-12-09T09:00"), DEFAULT_SCHEDULE)).toBe(false);
    expect(isAfterHours(at("2026-12-09T17:59"), DEFAULT_SCHEDULE)).toBe(false);
  });
  it("flags evenings, early mornings and weekends", () => {
    expect(isAfterHours(at("2026-12-09T18:00"), DEFAULT_SCHEDULE)).toBe(true);
    expect(isAfterHours(at("2026-12-09T07:59"), DEFAULT_SCHEDULE)).toBe(true);
    expect(isAfterHours(at("2026-12-12T11:00"), DEFAULT_SCHEDULE)).toBe(true);
  });
  it("respects a custom schedule", () => {
    const sundayToThursday = { startHour: 9, endHour: 17, workDays: [7, 1, 2, 3, 4] };
    expect(isAfterHours(at("2026-12-13T10:00"), sundayToThursday)).toBe(false);
    expect(isAfterHours(at("2026-12-11T10:00"), sundayToThursday)).toBe(true);
  });
});

describe("classifyCommit", () => {
  it("lets a conventional prefix win over keywords", () => {
    expect(classifyCommit("feat: correct the bond fee")).toBe("feat");
    expect(classifyCommit("fix(api)!: add null check")).toBe("fix");
    expect(classifyCommit("refactor: fix naming")).toBe("refactor");
  });
  it("falls back to keywords, checking fixes before features", () => {
    expect(classifyCommit("add null check to fix crash")).toBe("fix");
    expect(classifyCommit("Implemented POS endpoints")).toBe("feat");
    expect(classifyCommit("Bump jose to 6.3.1")).toBe("chore");
    expect(classifyCommit("wip")).toBe("other");
  });
  it("strips the prefix for display", () => {
    expect(stripConventionalPrefix("feat(ui): add the wrap story")).toBe("add the wrap story");
    expect(stripConventionalPrefix("plain message")).toBe("plain message");
  });
});

describe("computeWrap", () => {
  const days = (entries: [string, number][]): CalendarDay[] => entries.map(([date, count]) => ({ date, count }));

  it("buckets commits by local hour and weekday and finds the latest-feeling commit", () => {
    const wrap = computeWrap(
      activity({
        commits: [
          commitAt("2026-12-09T10:00"),
          commitAt("2026-12-09T10:30"),
          commitAt("2026-12-09T23:15", "fix: late one"),
          commitAt("2026-12-10T03:40", "fix: very late one"),
          commitAt("2026-12-12T14:00"),
        ],
      }),
    );
    expect(wrap.time.sampleSize).toBe(5);
    expect(wrap.time.peakHour).toBe(10);
    expect(wrap.time.afterHours).toBe(3);
    expect(wrap.time.lateNight).toBe(2);
    expect(wrap.time.weekend).toBe(1);
    expect(wrap.time.latestCommit).toMatchObject({ localTime: "03:40", message: "fix: very late one" });
    expect(wrap.time.weekdays[2]).toBe(3); // Wednesday
  });

  it("finds the longest streak across month boundaries and the busiest month", () => {
    const wrap = computeWrap(
      activity({
        calendar: days([
          ["2026-01-30", 2],
          ["2026-01-31", 1],
          ["2026-02-01", 4],
          ["2026-02-02", 0],
          ["2026-02-03", 9],
          ["2026-03-10", 1],
        ]),
      }),
      { today: "2026-03-11" },
    );
    expect(wrap.calendar.longestStreak).toEqual({ days: 3, start: "2026-01-30", end: "2026-02-01" });
    expect(wrap.calendar.currentStreak).toBe(1);
    expect(wrap.calendar.busiestDay).toEqual({ date: "2026-02-03", count: 9 });
    expect(wrap.calendar.busiestMonth).toBe(1);
    expect(wrap.calendar.activeDays).toBe(5);
  });

  it("summarises pull requests with a median merge time", () => {
    const pr = (n: number, created: string, merged: string | null, size = 10) => ({
      number: n,
      title: `PR ${n}`,
      url: "",
      repository: "acme/api",
      createdAt: created,
      mergedAt: merged,
      closedAt: merged,
      additions: size,
      deletions: 0,
    });
    const wrap = computeWrap(
      activity({
        pullRequests: [
          pr(1, "2026-01-01T10:00:00Z", "2026-01-01T12:00:00Z"),
          pr(2, "2026-01-02T10:00:00Z", "2026-01-03T10:00:00Z", 900),
          pr(3, "2026-01-04T10:00:00Z", null),
        ],
      }),
    );
    expect(wrap.pullRequests).toMatchObject({ opened: 3, merged: 2, medianHoursToMerge: 13 });
    expect(wrap.pullRequests.biggest?.number).toBe(2);
    expect(wrap.pullRequests.fastestMerge?.hours).toBe(2);
  });

  it("separates reviews given to others from reviews on your own pull requests", () => {
    const review = (state: "APPROVED" | "CHANGES_REQUESTED" | "COMMENTED", author: string | null) => ({
      state,
      submittedAt: "2026-05-01T10:00:00Z",
      pullRequestAuthor: author,
      repository: "acme/api",
    });
    const wrap = computeWrap(
      activity({
        reviews: [
          review("APPROVED", "grace"),
          review("CHANGES_REQUESTED", "linus"),
          review("COMMENTED", "Ada"),
          review("APPROVED", "grace"),
        ],
      }),
    );
    expect(wrap.reviews).toEqual({ given: 4, approvals: 2, changesRequested: 1, comments: 1, forOthers: 3, peopleHelped: 2 });
  });

  it("awards Midnight Committer to someone who mostly commits late", () => {
    const commits = Array.from({ length: 30 }, (_, i) =>
      commitAt(`2026-06-${String((i % 28) + 1).padStart(2, "0")}T${i % 3 === 0 ? "14" : "23"}:10`),
    );
    const wrap = computeWrap(activity({ commits }));
    expect(wrap.nickname.id).toBe("night-owl");
    expect(wrap.nickname.mood).toBe("night");
  });

  it("falls back to a friendly nickname when there is too little evidence", () => {
    const wrap = computeWrap(activity({ commits: [commitAt("2026-06-01T23:00")] }));
    expect(wrap.nickname.id).toBe("contributor");
    expect(wrap.badges).toEqual([]);
  });
});

describe("projects and shipping", () => {
  const pr = (repository: string, baseRefName: string, merged = true) => ({
    number: 1,
    title: "x",
    url: "#",
    repository,
    baseRefName,
    createdAt: "2026-03-01T10:00:00Z",
    mergedAt: merged ? "2026-03-01T12:00:00Z" : null,
    closedAt: null,
    additions: 1,
    deletions: 1,
  });
  const raw = activity({
    repositories: [
      {
        name: "acme/api",
        url: "#",
        isPrivate: true,
        language: null,
        commits: 100,
        branches: { defaultBranch: "dev", production: "main", development: "dev", productionCommits: 70, developmentCommits: 100 },
      },
      {
        name: "acme/site",
        url: "#",
        isPrivate: false,
        language: null,
        commits: 20,
        branches: { defaultBranch: "main", production: "main", development: null, productionCommits: 20, developmentCommits: null },
      },
      { name: "acme/old", url: "#", isPrivate: false, language: null, commits: 5 },
    ],
    pullRequests: [
      pr("acme/api", "dev"),
      pr("acme/api", "main"),
      pr("acme/api", "main", false),
      pr("acme/site", "main"),
      pr("acme/old", "master"),
    ],
  });
  const wrap = computeWrap(raw);

  it("credits merged pull requests into each project's production branch", () => {
    expect(wrap.projects.map((p) => [p.name, p.mergedPullRequests, p.shippedPullRequests])).toEqual([
      ["acme/api", 2, 1],
      ["acme/site", 1, 1],
      ["acme/old", 1, 1],
    ]);
  });

  it("totals what reached production, counting single-branch repos as both", () => {
    expect(wrap.shipping).toEqual({
      productionCommits: 90,
      developmentCommits: 120,
      shippedPullRequests: 3,
      productionBranches: ["main"],
      developmentBranches: ["dev"],
      liveProjects: 2,
    });
  });

  it("has no shipping picture without branch data", () => {
    expect(computeWrap(activity()).shipping).toBeNull();
  });
});

describe("unmerged work", () => {
  const pr = (createdAt: string, state: "open" | "merged" | "closed") => ({
    number: 1,
    title: "x",
    url: "#",
    repository: "acme/api",
    baseRefName: "dev",
    createdAt,
    additions: 1,
    deletions: 1,
    mergedAt: state === "merged" ? "2026-06-02T00:00:00Z" : null,
    closedAt: state === "open" ? null : "2026-06-02T00:00:00Z",
  });
  const branch = (name: string, aheadBy: number) => ({
    repository: "acme/api",
    name,
    lastCommitAt: "2026-05-01T10:00:00Z",
    aheadBy,
    hasOpenPullRequest: false,
  });

  const wrap = computeWrap(
    activity({
      pullRequests: [
        pr("2026-12-01T00:00:00Z", "open"),
        pr("2026-11-01T00:00:00Z", "open"),
        pr("2026-06-01T00:00:00Z", "merged"),
        pr("2026-05-01T00:00:00Z", "closed"),
      ],
      unmergedBranches: [branch("spike/a", 3), branch("feat/b", 12)],
    }),
    { today: "2026-12-10" },
  );

  it("separates open, stale and abandoned pull requests", () => {
    expect(wrap.unmerged.openPullRequests).toBe(2);
    expect(wrap.unmerged.stalePullRequests).toBe(1);
    expect(wrap.unmerged.abandonedPullRequests).toBe(1);
    expect(wrap.unmerged.oldestOpen?.days).toBe(39);
  });

  it("lists unmerged branches biggest first and totals their commits", () => {
    expect(wrap.unmerged.branches.map((b) => b.name)).toEqual(["feat/b", "spike/a"]);
    expect(wrap.unmerged.branchCommits).toBe(15);
  });

  it("is empty when everything landed", () => {
    expect(computeWrap(activity()).unmerged).toMatchObject({ openPullRequests: 0, branches: [], branchCommits: 0, oldestOpen: null });
  });
});

describe("private work a token can't read", () => {
  // A personal sign-in: two visible commits, the rest of the year a bare count.
  const days: CalendarDay[] = Array.from({ length: 28 }, (_, i) => ({
    date: `2026-03-${String(i + 1).padStart(2, "0")}`,
    count: i % 7 === 3 ? 40 : 5, // 2026-03-04, 11, 18, 25: Wednesdays are the big days
  }));
  const raw = activity({
    organization: null,
    totals: { commits: 2, pullRequests: 0, reviews: 0, issues: 0, restricted: 400 },
    calendar: days,
    commits: [commitAt("2026-03-04T10:00"), commitAt("2026-03-05T11:00")],
  });

  it("leads with contributions, which include the private work", () => {
    const w = computeWrap(raw);
    expect(w.headline).toEqual({ value: w.totals.contributions, label: "contributions", includesPrivate: true });
    expect(w.totals.commits).toBe(2); // never inflated: GitHub doesn't say which private contributions were commits
  });

  it("keeps leading with commits when they are most of the year", () => {
    const w = computeWrap(activity({ totals: { commits: 500, pullRequests: 0, reviews: 0, issues: 0, restricted: 20 }, calendar: days }));
    expect(w.headline).toMatchObject({ label: "commits", value: 500, includesPrivate: false });
  });

  it("finds the weekly rhythm from the calendar", () => {
    const w = computeWrap(raw);
    expect(w.calendar.peakWeekday).toBe(2); // Wednesday
    expect(w.calendar.weekdays.reduce((a, b) => a + b, 0)).toBe(w.totals.contributions);
  });

  it("fills the summary with known stats, not zeros", () => {
    const labels = summaryStats(computeWrap(raw)).map((s) => s.label);
    expect(labels[0]).toBe("contributions");
    expect(labels).not.toContain("after hours");
    expect(labels).not.toContain("PRs merged");
    expect(labels).toContain("in private repos");
  });

  it("names the habit", () => {
    expect(computeWrap(raw).nickname.id).toBe("private-repo-ghost");
  });
});

describe("recognition", () => {
  const recognition = (overrides = {}) => ({
    followers: 0,
    sponsors: 0,
    stars: 0,
    topRepositories: [],
    starsThisYear: null,
    badges: [],
    ...overrides,
  });

  it("stays quiet when there is nothing to celebrate", () => {
    expect(computeWrap(activity({ recognition: recognition({ followers: 3 }) })).recognition).toBeNull();
    expect(computeWrap(activity()).recognition).toBeNull();
  });

  it("celebrates stars and GitHub programs", () => {
    expect(computeWrap(activity({ recognition: recognition({ stars: 1 }) })).recognition?.stars).toBe(1);
    expect(computeWrap(activity({ recognition: recognition({ badges: ["github-star"] }) })).recognition?.badges).toEqual(["github-star"]);
  });

  it("puts earned stars in the summary and can award Star Magnet", () => {
    const w = computeWrap(activity({ recognition: recognition({ stars: 3000 }) }));
    expect(summaryStats(w).map((s) => s.label)).toContain("stars earned");
    expect(w.nickname.id).toBe("star-magnet");
  });
});
