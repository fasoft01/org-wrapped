import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const json = (body: unknown, headers: Record<string, string> = {}, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const ada = { id: 7, username: "ada", name: "Ada Lovelace", avatar_url: "https://gitlab.com/uploads/-/system/user/avatar/7/a.png" };

async function load() {
  vi.resetModules();
  vi.stubEnv("GITHUB_CLIENT_ID", "id");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "secret");
  vi.stubEnv("SESSION_SECRET", "s".repeat(40));
  vi.stubEnv("GITLAB_CLIENT_ID", "gl-id");
  vi.stubEnv("GITLAB_CLIENT_SECRET", "gl-secret");
  vi.stubEnv("GITLAB_URL", "https://gitlab.example.com");
  return import("./fetchers");
}

type Route = (url: URL, body: string) => Response | undefined;

/** A fake GitLab: each route answers the requests it recognises; anything else is a test bug. */
function gitlab(...routes: Route[]) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      const body = String(init?.body ?? "");
      calls.push(`${url.pathname}${url.search}`);
      for (const route of routes) {
        const response = route(url, body);
        if (response) return response;
      }
      throw new Error(`Unexpected request: ${url.pathname}${url.search} ${body}`);
    }),
  );
  return calls;
}

const path =
  (p: string, answer: (url: URL) => Response): Route =>
  (url) =>
    url.pathname === `/api/v4${p}` ? answer(url) : undefined;
const firstPage = (items: unknown[]) => (url: URL) => json(url.searchParams.get("page") === "1" ? items : []);

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("fetchActivity", () => {
  const events = [
    // Three commits pushed to project 11, and one branch deleted (no commits).
    {
      project_id: 11,
      action_name: "pushed to",
      target_type: null,
      target_iid: null,
      created_at: "2026-03-11T19:05:00Z",
      push_data: { commit_count: 3, ref_type: "branch" },
    },
    {
      project_id: 11,
      action_name: "deleted",
      target_type: null,
      target_iid: null,
      created_at: "2026-03-11T19:06:00Z",
      push_data: { commit_count: 0, ref_type: "branch" },
    },
    { project_id: 11, action_name: "opened", target_type: "MergeRequest", target_iid: 4, created_at: "2026-03-12T09:00:00Z" },
    { project_id: 11, action_name: "approved", target_type: "MergeRequest", target_iid: 5, created_at: "2026-03-13T10:00:00Z" },
    // Two comments on someone else's merge request on one day: one "commented" review.
    {
      project_id: 11,
      action_name: "commented on",
      target_type: "DiffNote",
      target_iid: null,
      created_at: "2026-03-14T10:00:00Z",
      note: { noteable_type: "MergeRequest", noteable_iid: 6 },
    },
    {
      project_id: 11,
      action_name: "commented on",
      target_type: "Note",
      target_iid: null,
      created_at: "2026-03-14T11:00:00Z",
      note: { noteable_type: "MergeRequest", noteable_iid: 6 },
    },
    // A comment on Ada's own merge request is conversation, not a review.
    {
      project_id: 11,
      action_name: "commented on",
      target_type: "Note",
      target_iid: null,
      created_at: "2026-03-15T11:00:00Z",
      note: { noteable_type: "MergeRequest", noteable_iid: 4 },
    },
    { project_id: 11, action_name: "opened", target_type: "Issue", target_iid: 9, created_at: "2026-04-01T08:00:00Z" },
  ];

  function fakeGitLab() {
    return gitlab(
      path("/users", () => json([ada])),
      path("/user", () => json({ ...ada, commit_email: "ada@work.example" })),
      path("/users/7/events", firstPage(events)),
      path("/users/7", () => json({ ...ada, followers: 12 })),
      path(
        "/users/7/projects",
        firstPage([{ path_with_namespace: "ada/engine", web_url: "https://gitlab.example.com/ada/engine", star_count: 40 }]),
      ),
      path("/projects/11/repository/commits", (url) =>
        json(
          url.searchParams.get("page") !== "1"
            ? []
            : [
                {
                  id: "c1",
                  title: "feat: analytical engine",
                  authored_date: "2026-03-11T21:05:33.000+02:00",
                  author_name: "Ada Lovelace",
                  author_email: "ada@work.example",
                  web_url: "https://gitlab.example.com/acme/api/-/commit/c1",
                  stats: { additions: 120, deletions: 4 },
                },
                {
                  id: "c2",
                  title: "fix: bernoulli numbers",
                  authored_date: "2026-03-11T21:15:00.000+02:00",
                  author_name: "ada",
                  author_email: "ada@home.example",
                  web_url: "https://gitlab.example.com/acme/api/-/commit/c2",
                  stats: { additions: 3, deletions: 1 },
                },
                // Matched GitLab's loose author search, but isn't Ada.
                {
                  id: "c3",
                  title: "chore: someone else",
                  authored_date: "2026-03-11T22:00:00.000+02:00",
                  author_name: "Ada Lovelace-Byron",
                  author_email: "byron@example.com",
                  web_url: "https://gitlab.example.com/acme/api/-/commit/c3",
                  stats: { additions: 1, deletions: 1 },
                },
              ],
        ),
      ),
      path(
        "/merge_requests",
        firstPage([
          {
            iid: 4,
            project_id: 11,
            title: "Analytical engine",
            web_url: "https://gitlab.example.com/acme/api/-/merge_requests/4",
            state: "merged",
            created_at: "2026-03-12T09:00:00Z",
            merged_at: "2026-03-12T15:00:00Z",
            closed_at: null,
            target_branch: "main",
            references: { full: "acme/api!4" },
          },
        ]),
      ),
      (url, body) => {
        if (url.pathname !== "/api/graphql") return undefined;
        if (body.includes("projects(ids")) {
          return json({
            data: {
              projects: {
                nodes: [
                  {
                    id: "gid://gitlab/Project/11",
                    fullPath: "acme/api",
                    webUrl: "https://gitlab.example.com/acme/api",
                    visibility: "private",
                    languages: [
                      { name: "Ruby", color: "#701516", share: 20 },
                      { name: "Go", color: "#00ADD8", share: 80 },
                    ],
                  },
                ],
              },
            },
          });
        }
        return json({
          data: {
            p0: {
              fullPath: "acme/api",
              mergeRequests: {
                nodes: [
                  { iid: "4", author: { username: "ada" }, diffStatsSummary: { additions: 400, deletions: 20 } },
                  { iid: "5", author: { username: "grace" }, diffStatsSummary: { additions: 5, deletions: 5 } },
                  { iid: "6", author: { username: "grace" }, diffStatsSummary: { additions: 9, deletions: 0 } },
                ],
              },
            },
          },
        });
      },
    );
  }

  it("builds a wrap from GitLab events, commits and merge requests", async () => {
    const { fetchActivity } = await load();
    fakeGitLab();
    const raw = await fetchActivity("token", "ada", 2026, null);
    expect(raw).not.toBeNull();
    expect(raw!.provider).toBe("gitlab");
    expect(raw!.user).toEqual({ login: "ada", name: "Ada Lovelace", avatarUrl: `/api/avatar?src=${encodeURIComponent(ada.avatar_url)}` });

    // Commits read in full beat the push count; the look-alike author is left out.
    expect(raw!.commits.map((c) => c.oid)).toEqual(["c1", "c2"]);
    expect(raw!.commits[0]).toMatchObject({ authoredDate: "2026-03-11T21:05:33.000+02:00", repository: "acme/api", additions: 120 });
    expect(raw!.repositories).toEqual([
      {
        name: "acme/api",
        url: "https://gitlab.example.com/acme/api",
        isPrivate: true,
        language: { name: "Go", color: "#00ADD8" },
        commits: 2,
      },
    ]);

    expect(raw!.pullRequests).toEqual([
      expect.objectContaining({
        number: 4,
        repository: "acme/api",
        mergedAt: "2026-03-12T15:00:00Z",
        closedAt: "2026-03-12T15:00:00Z",
        additions: 400,
        deletions: 20,
        baseRefName: "main",
      }),
    ]);
    expect(raw!.reviews).toEqual([
      { state: "APPROVED", submittedAt: "2026-03-13T10:00:00Z", pullRequestAuthor: "grace", repository: "acme/api" },
      { state: "COMMENTED", submittedAt: "2026-03-14T10:00:00Z", pullRequestAuthor: "grace", repository: "acme/api" },
    ]);
    expect(raw!.totals).toEqual({ commits: 2, pullRequests: 1, reviews: 2, issues: 1, restricted: 0 });
    expect(raw!.recognition).toMatchObject({ followers: 12, stars: 40, badges: [], starsThisYear: null });
    expect(raw!.missing).toEqual([]);
  });

  it("rebuilds the contribution calendar, quiet days included", async () => {
    const { fetchActivity } = await load();
    fakeGitLab();
    const raw = await fetchActivity("token", "ada", 2025, null);
    // 2025 is a whole past year: every day is there.
    expect(raw!.calendar).toHaveLength(365);
    expect(raw!.calendar[0]).toEqual({ date: "2025-01-01", count: 0 });
  });

  it("returns null for someone GitLab doesn't know", async () => {
    const { fetchActivity } = await load();
    gitlab(
      path("/users", () => json([])),
      path("/user", () => json(ada)),
    );
    await expect(fetchActivity("token", "nobody", 2026, null)).resolves.toBeNull();
  });

  it("turns an expired sign-in into the error pages already explain", async () => {
    const { fetchActivity } = await load();
    const { GitHubError } = await import("../github/client");
    gitlab(() => json({ message: "401 Unauthorized" }, {}, 401));
    const failure = fetchActivity("token", "ada", 2026, null);
    await expect(failure).rejects.toBeInstanceOf(GitHubError);
    await expect(failure).rejects.toMatchObject({ kind: "unauthorized", provider: "gitlab" });
  });
});

describe("fetchOrganization", () => {
  it("reads the group by its address form, with inherited members and the viewer's role", async () => {
    const { fetchOrganization } = await load();
    const calls = gitlab(
      path("/groups/acme%2Fplatform", () =>
        json({ id: 42, name: "Platform", full_name: "Acme / Platform", full_path: "acme/platform", avatar_url: null, parent_id: 1 }),
      ),
      (url) =>
        url.pathname === "/api/v4/groups/acme/platform"
          ? json({ id: 42, name: "Platform", full_name: "Acme / Platform", full_path: "acme/platform", avatar_url: null, parent_id: 1 })
          : undefined,
      path("/user", () => json(ada)),
      path(
        "/groups/42/members/all",
        firstPage([
          { ...ada, access_level: 30, state: "active" },
          { ...ada, access_level: 50, state: "active" },
          { id: 8, username: "grace", name: "Grace Hopper", avatar_url: null, access_level: 40, state: "active" },
          { id: 9, username: "gone", name: "Gone", avatar_url: null, access_level: 30, state: "blocked" },
        ]),
      ),
    );
    const org = await fetchOrganization("token", "acme~platform");
    expect(calls[0]).toMatch(/^\/api\/v4\/groups\/acme(%2F|\/)platform\?/);
    expect(org).toMatchObject({
      id: "42",
      login: "acme~platform",
      name: "Acme / Platform",
      viewerIsAMember: true,
      viewerCanAdminister: true,
    });
    expect(org!.members.map((m) => m.login)).toEqual(["ada", "grace"]);
  });

  it("is null when the group can't be seen", async () => {
    const { fetchOrganization } = await load();
    gitlab(
      (url) => (url.pathname.startsWith("/api/v4/groups/") ? json({ message: "404 Group Not Found" }, {}, 404) : undefined),
      path("/user", () => json(ada)),
    );
    await expect(fetchOrganization("token", "secret")).resolves.toBeNull();
  });
});

describe("fetchTeamStats", () => {
  it("counts each member's work inside the group's projects only", async () => {
    const { fetchTeamStats } = await load();
    gitlab(
      path("/groups/42/projects", firstPage([{ id: 11 }])),
      path(
        "/users/ada/events",
        firstPage([
          {
            project_id: 11,
            action_name: "pushed to",
            target_type: null,
            target_iid: null,
            created_at: "2026-02-02T10:00:00Z",
            push_data: { commit_count: 4, ref_type: "branch" },
          },
          {
            project_id: 11,
            action_name: "pushed to",
            target_type: null,
            target_iid: null,
            created_at: "2026-02-03T10:00:00Z",
            push_data: { commit_count: 1, ref_type: "branch" },
          },
          // Outside the group: not counted.
          {
            project_id: 99,
            action_name: "pushed to",
            target_type: null,
            target_iid: null,
            created_at: "2026-02-04T10:00:00Z",
            push_data: { commit_count: 50, ref_type: "branch" },
          },
          { project_id: 11, action_name: "approved", target_type: "MergeRequest", target_iid: 5, created_at: "2026-02-05T10:00:00Z" },
        ]),
      ),
      path("/groups/42/merge_requests", (url) =>
        url.searchParams.get("state") === "opened"
          ? json([{}], { "x-total": "2" })
          : json(
              url.searchParams.get("page") === "1"
                ? [
                    { iid: 1, project_id: 11, state: "merged" },
                    { iid: 2, project_id: 11, state: "closed" },
                  ]
                : [],
            ),
      ),
    );
    const org = {
      id: "42",
      login: "acme",
      name: "Acme",
      avatarUrl: "",
      viewerCanAdminister: true,
      viewerIsAMember: true,
      members: [{ login: "ada", name: "Ada", avatarUrl: "" }],
    };
    const [row] = await fetchTeamStats("token", org, 2026);
    expect(row).toMatchObject({
      login: "ada",
      commits: 5,
      pullRequests: 2,
      mergedPullRequests: 1,
      abandonedPullRequests: 1,
      openPullRequests: 2,
      reviews: 1,
      reviewedForOthers: 1,
      restricted: 0,
      activeDays: 3,
      longestStreak: 2,
    });
  });
});

describe("helpers", () => {
  it("asks the events API for the days either side of the year (both ends are exclusive)", async () => {
    const { eventWindow } = await load();
    expect(eventWindow(2025, new Date("2026-06-01T00:00:00Z"))).toEqual({
      after: "2024-12-31",
      before: "2026-01-01",
      lastDate: "2025-12-31",
    });
    expect(eventWindow(2026, new Date("2026-06-01T12:00:00Z"))).toEqual({
      after: "2025-12-31",
      before: "2026-06-02",
      lastDate: "2026-06-01",
    });
  });

  it("lists one entry per group tree, marking the ones the viewer owns", async () => {
    const { outermostGroups } = await load();
    const groups = [
      { id: 1, name: "Acme", full_path: "acme", avatar_url: null, parent_id: null },
      { id: 2, name: "Platform", full_path: "acme/platform", avatar_url: null, parent_id: 1 },
      { id: 3, name: "Team", full_path: "other/team", avatar_url: null, parent_id: 77 },
    ];
    expect(outermostGroups(groups, new Set([3])).map((g) => [g.login, g.viewerCanAdminister])).toEqual([
      ["acme", false],
      ["other~team", true],
    ]);
  });

  it("finds a merge request's project path from its reference or its address", async () => {
    const { projectPathOf } = await load();
    expect(projectPathOf({ iid: 3, references: { full: "acme/sub/api!3" }, web_url: "" })).toBe("acme/sub/api");
    expect(projectPathOf({ iid: 3, web_url: "https://gitlab.example.com/acme/api/-/merge_requests/3" })).toBe("acme/api");
  });
});

describe("privateContributions", () => {
  const event = (created_at: string) =>
    ({ project_id: 1, action_name: "pushed to", target_type: null, target_iid: null, created_at }) as never;

  it("counts what the profile shows beyond the visible events, day by day", async () => {
    const { privateContributions } = await load();
    const calendar = { "2026-03-02": 5, "2026-03-03": 1, "2026-03-09": 2 };
    const visible = [event("2026-03-02T10:00:00Z"), event("2026-03-03T10:00:00Z")];
    expect(Object.fromEntries(privateContributions(calendar, visible, 2026, "2026-12-15"))).toEqual({ "2026-03-02": 4, "2026-03-09": 2 });
  });

  it("doesn't count a visible event twice when time zones put it on the next day", async () => {
    const { privateContributions } = await load();
    // Seen at 23:30 UTC on the 2nd; the person's calendar (UTC+2) has it on the 3rd.
    const calendar = { "2026-03-03": 1 };
    expect(privateContributions(calendar, [event("2026-03-02T23:30:00Z")], 2026, "2026-12-15").size).toBe(0);
  });

  it("only uses the last year the calendar covers, and only the wrap's year", async () => {
    const { privateContributions } = await load();
    const calendar = { "2025-12-20": 3, "2026-01-05": 2 };
    expect(Object.fromEntries(privateContributions(calendar, [], 2026, "2026-12-15"))).toEqual({ "2026-01-05": 2 });
    expect(Object.fromEntries(privateContributions(calendar, [], 2025, "2026-12-15"))).toEqual({ "2025-12-20": 3 });
    // 2024 is entirely before the calendar's year.
    expect(privateContributions({ "2024-06-01": 9 }, [], 2024, "2026-12-15").size).toBe(0);
  });
});

describe("fetchActivity for someone else", () => {
  it("adds the private work their profile counts, without details", async () => {
    const { fetchActivity } = await load();
    const grace = { id: 8, username: "grace", name: "Grace Hopper", avatar_url: null };
    const today = new Date().toISOString().slice(0, 10);
    const year = Number(today.slice(0, 4));
    const calendar: Record<string, number> = { [today]: 4 };
    gitlab(
      path("/users", () => json([grace])),
      path("/user", () => json(ada)),
      path("/users/8/events", firstPage([])),
      path("/users/8", () => json({ ...grace, followers: 0 })),
      path("/users/8/projects", firstPage([])),
      path("/merge_requests", firstPage([])),
      (url) => (url.pathname === "/users/grace/calendar.json" ? json(calendar) : undefined),
    );
    const raw = await fetchActivity("token", "grace", year, null);
    expect(raw!.totals.restricted).toBe(4);
    expect(raw!.calendar.find((d) => d.date === today)?.count).toBe(4);
    expect(raw!.commits).toEqual([]);
  });
});
