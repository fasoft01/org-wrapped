import { describe, expect, it } from "vitest";
import { computeWrap } from "./compute";
import {
  computeProjectStats,
  groupRepositories,
  parseRepoList,
  personalProjectActivity,
  projectPath,
  projectStem,
  resolveProject,
  type OrgRepository,
  type ProjectActivity,
  type ProjectAuthor,
  type ProjectCommit,
  type ProjectPullRequest,
} from "./projects";

const repo = (name: string): OrgRepository => ({
  name,
  url: `https://github.com/acme/${name}`,
  description: null,
  pushedAt: "2026-06-01T00:00:00Z",
  isArchived: false,
  language: null,
});

describe("projectStem", () => {
  it("drops role words from the end of a repository name", () => {
    expect(projectStem("land-tenure-backend")).toBe("land-tenure");
    expect(projectStem("Deeds-Backend")).toBe("deeds");
    expect(projectStem("smartserve_mobile_app")).toBe("smartserve");
    expect(projectStem("payments-api-gateway")).toBe("payments");
  });

  it("keeps a name that is only a role word", () => {
    expect(projectStem("api")).toBe("api");
    expect(projectStem("web-app")).toBe("web");
  });
});

describe("groupRepositories", () => {
  it("groups repositories sharing a product stem, biggest first", () => {
    const groups = groupRepositories(
      ["smartserve-backend", "smartserve-mobile", "smartserve-web", "deeds-backend", "deeds-portal", "notifications-service", "infra"].map(
        repo,
      ),
    );
    expect(groups).toEqual([
      { slug: "smartserve", name: "Smartserve", repos: ["smartserve-backend", "smartserve-mobile", "smartserve-web"] },
      { slug: "deeds", name: "Deeds", repos: ["deeds-backend", "deeds-portal"] },
    ]);
  });

  it("leaves single repositories to the picker", () => {
    expect(groupRepositories(["alpha-api", "beta-web"].map(repo))).toEqual([]);
  });
});

describe("hand-picked projects", () => {
  const known = ["Deeds-Backend", "ZIM-Portal", "Land-Tenure-Backend"].map(repo);

  it("keeps only repositories the organization has, in its own spelling", () => {
    expect(parseRepoList("zim-portal, deeds-backend,nope,../etc,ZIM-Portal", known)).toEqual(["Deeds-Backend", "ZIM-Portal"]);
  });

  it("resolves a custom project and links back to it", () => {
    const project = resolveProject("custom", "ZIM-Portal,Deeds-Backend", known)!;
    expect(project).toEqual({ slug: "custom", name: "Deeds-Backend + ZIM-Portal", repos: ["Deeds-Backend", "ZIM-Portal"] });
    expect(projectPath("acme", project, 2026, "/wrap")).toBe("/org/acme/projects/custom/wrap?repos=Deeds-Backend%2CZIM-Portal&year=2026");
  });

  it("refuses an empty or unknown selection", () => {
    expect(resolveProject("custom", "nope", known)).toBeNull();
    expect(resolveProject("unknown-slug", undefined, known)).toBeNull();
  });
});

const ada: ProjectAuthor = { login: "ada", name: "Ada Lovelace", avatarUrl: "https://avatars.githubusercontent.com/u/1" };
const grace: ProjectAuthor = { login: "grace", name: "Grace Hopper", avatarUrl: "https://avatars.githubusercontent.com/u/2" };
const ghost: ProjectAuthor = { login: null, name: "laptop", avatarUrl: null };

const commit = (author: ProjectAuthor, authoredDate: string, repository = "api"): ProjectCommit => ({
  oid: Math.random().toString(16).slice(2),
  authoredDate,
  message: "feat: work",
  additions: 10,
  deletions: 2,
  repository,
  url: "#",
  author,
});

const pr = (author: ProjectAuthor, reviewers: string[], merged = true): ProjectPullRequest => ({
  number: 1,
  title: "Add things",
  url: "#",
  repository: "api",
  createdAt: "2026-03-01T10:00:00Z",
  mergedAt: merged ? "2026-03-01T14:00:00Z" : null,
  closedAt: merged ? "2026-03-01T14:00:00Z" : null,
  additions: 100,
  deletions: 20,
  baseRefName: "dev",
  author,
  reviews: reviewers.map((r) => ({ author: r, state: "APPROVED" as const, submittedAt: "2026-03-01T12:00:00Z" })),
});

const activity: ProjectActivity = {
  org: "acme",
  year: 2026,
  project: { slug: "shop", name: "Shop", repos: ["api", "web"] },
  repos: [
    { name: "api", url: "#", branch: "dev", language: null },
    { name: "web", url: "#", branch: "main", language: null },
  ],
  commits: [
    commit(ada, "2026-03-02T09:00:00+02:00"),
    commit(ada, "2026-03-03T22:30:00+02:00"),
    commit(ada, "2026-03-04T23:10:00+02:00", "web"),
    commit(grace, "2026-04-10T11:00:00+02:00", "web"),
    commit(ghost, "2026-04-11T11:00:00+02:00"),
    commit({ login: "dependabot[bot]", name: "dependabot", avatarUrl: null }, "2026-04-12T11:00:00+00:00"),
  ],
  mergedPullRequests: [pr(ada, ["grace", "ada"]), pr(grace, ["ada"])],
  openPullRequests: [pr(grace, [], false)],
  truncated: false,
};

describe("computeProjectStats", () => {
  const stats = computeProjectStats(activity);

  it("ranks people by commits and leaves bots out", () => {
    expect(stats.members.map((m) => [m.login, m.commits])).toEqual([
      ["ada", 3],
      ["grace", 1],
    ]);
    expect(stats.totals.commits).toBe(5);
  });

  it("counts unlinked authors in totals without ranking them", () => {
    expect(stats.unlinkedCommits).toBe(1);
    expect(stats.totals.contributors).toBe(3);
  });

  it("credits one review per reviewer per pull request, never for your own", () => {
    const by = Object.fromEntries(stats.members.map((m) => [m.login, m]));
    expect(by.ada.reviewedForOthers).toBe(1);
    expect(by.grace.reviewedForOthers).toBe(1);
    expect(by.grace.openPullRequests).toBe(1);
    expect(by.ada.mergedPullRequests).toBe(1);
  });

  it("works out activity days, streaks and where the work went", () => {
    const ada = stats.members.find((m) => m.login === "ada")!;
    expect(ada.activeDays).toBe(3);
    expect(ada.longestStreak).toBe(3);
    expect(stats.repos.map((r) => [r.name, r.commits])).toEqual([
      ["api", 3],
      ["web", 2],
    ]);
    expect(stats.months[2]).toBe(3);
    expect(stats.medianHoursToMerge).toBe(4);
  });
});

describe("personalProjectActivity", () => {
  it("gives a person their slice, which the normal wrap engine accepts", () => {
    const raw = personalProjectActivity(activity, "ADA", "2026-12-14")!;
    expect(raw.project).toBe("Shop");
    expect(raw.commits).toHaveLength(3);
    expect(raw.reviews).toEqual([expect.objectContaining({ pullRequestAuthor: "grace" })]);
    expect(raw.calendar.find((d) => d.date === "2026-03-03")?.count).toBe(1);
    expect(raw.calendar.at(-1)?.date).toBe("2026-12-14");

    const wrap = computeWrap(raw);
    expect(wrap.project).toBe("Shop");
    expect(wrap.totals.commits).toBe(3);
    expect(wrap.repositories.map((r) => r.name)).toEqual(["acme/api", "acme/web"]);
  });

  it("is empty for someone with nothing in the project", () => {
    expect(personalProjectActivity(activity, "linus", "2026-12-14")).toBeNull();
  });
});
