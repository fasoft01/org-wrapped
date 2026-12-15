import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { fetchViewer } = await import("./fetchers");
const { GitHubError } = await import("./client");

const profile = { login: "ada", name: "Ada Lovelace", avatarUrl: "https://avatars.githubusercontent.com/u/1" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Answers the profile query and the organizations query separately, like GitHub does. */
function github(orgs: () => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) =>
      String(init.body).includes("ViewerOrganizations") ? orgs() : json({ data: { viewer: profile } }),
    ),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("fetchViewer", () => {
  it("signs in a personal (read:user) token even though GitHub refuses its organizations", async () => {
    github(() =>
      json({
        data: null,
        errors: [{ type: "INSUFFICIENT_SCOPES", message: "Your token has not been granted the required scopes: read:org" }],
      }),
    );
    await expect(fetchViewer("token")).resolves.toEqual({ ...profile, organizations: [] });
  });

  it("lists organizations when the token may see them", async () => {
    const acme = { login: "acme", name: "Acme", avatarUrl: "https://avatars.githubusercontent.com/u/2", viewerCanAdminister: true };
    github(() => json({ data: { viewer: { organizations: { nodes: [acme, null] } } } }));
    await expect(fetchViewer("token")).resolves.toEqual({ ...profile, organizations: [acme] });
  });

  it("still fails when the sign-in itself is no longer valid", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ message: "Bad credentials" }, 401)),
    );
    await expect(fetchViewer("token")).rejects.toBeInstanceOf(GitHubError);
  });
});

describe("repoQualifierChunks", async () => {
  const { repoQualifierChunks } = await import("./fetchers");

  it("keeps every search under GitHub's length limit without losing a repository", () => {
    const repos = Array.from({ length: 12 }, (_, i) => `a-fairly-long-repository-name-${i}`);
    const chunks = repoQualifierChunks("dokumazw", repos, "is:pr is:merged merged:2026-01-01..2026-12-14");
    expect(chunks.length).toBeGreaterThan(1);
    for (const q of chunks) expect(q.length).toBeLessThanOrEqual(250);
    expect(chunks.join(" ").match(/repo:/g)).toHaveLength(12);
  });
});

describe("fetchActivity when GitHub answers oddly", async () => {
  const { fetchActivity } = await import("./fetchers");

  const summary = {
    user: {
      id: "U_1",
      login: "ada",
      name: "Ada",
      avatarUrl: "https://avatars.githubusercontent.com/u/1",
      contributionsCollection: {
        totalCommitContributions: 3,
        totalPullRequestContributions: 2,
        totalPullRequestReviewContributions: 2,
        totalIssueContributions: 0,
        restrictedContributionsCount: 0,
        contributionCalendar: { weeks: [{ contributionDays: [{ date: "2026-03-02", contributionCount: 3 }] }] },
        commitContributionsByRepository: [],
      },
    },
  };
  const reviews = {
    user: {
      contributionsCollection: {
        pullRequestReviewContributions: {
          pageInfo: { hasNextPage: false, endCursor: null },
          // An unreadable entry (deleted PR, hidden repo) comes back as null: this used to crash the wrap.
          nodes: [
            null,
            {
              pullRequestReview: { state: "APPROVED", submittedAt: "2026-03-02T10:00:00Z" },
              pullRequest: { author: { login: "grace" }, repository: { nameWithOwner: "acme/api" } },
            },
          ],
        },
      },
    },
  };

  /** Routes each GraphQL call by its operation name. */
  function github(routes: Record<string, () => Response>) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const op = /query (\w+)/.exec(JSON.parse(String(init.body)).query)?.[1] ?? "";
        return (routes[op] ?? (() => json({ data: null, errors: [{ message: "not mocked" }] })))();
      }),
    );
  }

  it("skips null entries and builds the wrap without a part GitHub failed to return", async () => {
    github({
      UserSummary: () => json({ data: summary }),
      UserReviews: () => json({ data: reviews }),
      PullRequestSearch: () => new Response("upstream error", { status: 502 }),
    });
    const raw = await fetchActivity("token", "ada", 2026, null);
    expect(raw?.reviews).toEqual([
      { state: "APPROVED", submittedAt: "2026-03-02T10:00:00Z", pullRequestAuthor: "grace", repository: "acme/api" },
    ]);
    expect(raw?.pullRequests).toEqual([]);
    expect(raw?.missing).toEqual(["pull requests"]);
  });

  it("still stops for an expired sign-in, so the person can be signed in again", async () => {
    github({
      UserSummary: () => json({ data: summary }),
      UserReviews: () => json({ message: "Bad credentials" }, 401),
      PullRequestSearch: () => json({ data: { search: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } }),
    });
    await expect(fetchActivity("token", "ada", 2026, null)).rejects.toMatchObject({ kind: "unauthorized" });
  });
});

describe("organization access restrictions", async () => {
  const { graphql } = await import("./client");

  it("are told apart from other refusals, so people get the way to approve the app", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({
          data: null,
          errors: [
            {
              type: "FORBIDDEN",
              message:
                "Although you appear to have the correct authorization credentials, the `dokumazw` organization has enabled OAuth App access restrictions.",
            },
          ],
        }),
      ),
    );
    await expect(graphql("token", "query Organization { x }")).rejects.toMatchObject({ kind: "restricted" });
  });

  it("are reported when GitHub returns the organization as null with the reason beside it", async () => {
    const { fetchOrganization } = await import("./fetchers");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({
          data: { organization: null },
          errors: [{ type: "FORBIDDEN", path: ["organization"], message: "Resource not accessible by integration" }],
        }),
      ),
    );
    await expect(fetchOrganization("token", "acme")).rejects.toMatchObject({ kind: "restricted" });
  });

  it("leave a truly unknown organization as not found", async () => {
    const { fetchOrganization } = await import("./fetchers");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({
          data: { organization: null },
          errors: [
            { type: "NOT_FOUND", path: ["organization"], message: "Could not resolve to an Organization with the login of 'nope'." },
          ],
        }),
      ),
    );
    await expect(fetchOrganization("token", "nope")).resolves.toBeNull();
  });
});

describe("GitHub gateway timeouts", async () => {
  const { graphql } = await import("./client");

  it("are retried, so one slow answer doesn't drop a part of the wrap", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("bad gateway", { status: 502 }))
      .mockResolvedValueOnce(json({ data: { ok: true } }));
    vi.stubGlobal("fetch", fetchMock);
    const pending = graphql("token", "query { ok }");
    await vi.runAllTimersAsync();
    await expect(pending).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("still fail after the retries run out", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bad gateway", { status: 502 })),
    );
    const pending = graphql("token", "query { ok }");
    const settled = expect(pending).rejects.toMatchObject({ kind: "unknown", message: "GitHub returned 502." });
    await vi.runAllTimersAsync();
    await settled;
    vi.useRealTimers();
  });
});
