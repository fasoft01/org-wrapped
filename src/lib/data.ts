import "server-only";
import { readTeamPass, type Session } from "./auth/session";
import { passGrants } from "./auth/team-pass";
import { cached, forget, isCached } from "./cache";
import { allow } from "./rate-limit";
import { getConfig } from "./config";
import * as GitHub from "./github/fetchers";
import {
  type PublicOrg,
  fetchActivity,
  fetchAppInstallations,
  fetchPublicOrgs,
  type Organization,
  type TeamMemberStats,
  type Viewer,
} from "./github/fetchers";
import * as GitLab from "./gitlab/fetchers";
import { publicTokenProblem } from "./gitlab/public-token";
import type { Provider } from "./provider";
import { maskRows, type MaskFlags } from "./privacy";
import { computeWrap, type Wrap } from "./wrap";
import {
  computeProjectStats,
  groupRepositories,
  personalProjectActivity,
  resolveProject,
  type OrgRepository,
  type ProjectActivity,
  type ProjectGroup,
  type ProjectStats,
} from "./wrap/projects";

const MINUTE = 60_000;

export type AccessDenial =
  | "needs-org-access"
  | "org-not-allowed"
  | "org-not-found"
  | "not-a-member"
  | "admins-only"
  | "user-not-found"
  | "project-not-found"
  | "not-in-project"
  | "lookup-off"
  | "lookup-busy";

/** Thrown when the viewer may not see something; pages turn it into a friendly screen. */
export class AccessError extends Error {
  constructor(public readonly reason: AccessDenial) {
    super(reason);
    this.name = "AccessError";
  }
}

/** What each provider can fetch. GitLab has no projects view yet: its groups show no projects. */
const SOURCES = {
  github: GitHub,
  gitlab: {
    fetchViewer: GitLab.fetchViewer,
    fetchOrganization: GitLab.fetchOrganization,
    fetchTeamStats: GitLab.fetchTeamStats,
    fetchActivity: (token: string, login: string, year: number, org: { id: string; login: string } | null) =>
      GitLab.fetchActivity(token, login, year, org),
    fetchOrgRepositories: async (): Promise<OrgRepository[]> => [],
    fetchProjectActivity: async (): Promise<ProjectActivity> => {
      throw new AccessError("project-not-found");
    },
  },
} satisfies Record<
  Provider,
  Pick<
    typeof GitHub,
    "fetchViewer" | "fetchOrganization" | "fetchTeamStats" | "fetchActivity" | "fetchOrgRepositories" | "fetchProjectActivity"
  >
>;

const source = (session: Session) => SOURCES[session.provider];

/**
 * The viewer's identity is the cache namespace: two viewers can see different private repos. GitLab
 * sign-ins get their own, so a GitLab and a GitHub account with one username never share an entry.
 */
const ns = (session: Session) => namespace(session.login, session.provider);
const namespace = (login: string, provider: Provider) => (provider === "gitlab" ? `gitlab:${login}` : login || "dev");

const viewerKey = (login: string, provider: Provider) => `${namespace(login, provider)}:viewer`;

export async function getViewer(session: Session): Promise<Viewer> {
  const key = viewerKey(session.login, session.provider);
  const viewer = await cached(key, 10 * MINUTE, () => source(session).fetchViewer(session.token));
  // No organizations usually means "not approved yet": don't keep that, so approving shows at once.
  if (!viewer.organizations.length) forget(key);
  return viewer;
}

const installationsKey = (login: string) => `${login || "dev"}:installations`;

/**
 * Organizations where the GitHub App is installed. An empty answer isn't kept: the next step for
 * someone with none is installing it, and the list must show the new organization when they're back.
 */
async function getAppInstallations(session: Session) {
  const orgs = await cached(installationsKey(session.login), 5 * MINUTE, () => fetchAppInstallations(session.token));
  if (!orgs.length) forget(installationsKey(session.login));
  return orgs;
}

/** Called on sign-in: a new token may reach organizations the cached lists don't have yet. */
export function forgetSignInLists(login: string, provider: Provider = "github"): void {
  forget(viewerKey(login, provider));
  if (provider === "github") forget(installationsKey(login));
}

/** Organizations (GitLab: groups) the viewer belongs to that this deployment allows. */
export async function getViewerOrgs(session: Session) {
  const { allowedOrgs, githubApp } = getConfig();
  const orgs = githubApp && session.provider === "github" ? await getAppInstallations(session) : (await getViewer(session)).organizations;
  return orgs.filter((o) => !allowedOrgs || allowedOrgs.includes(o.login.toLowerCase()));
}

export interface OrgAccess {
  org: Organization;
  viewer: Viewer;
  isAdmin: boolean;
  /** Whether the viewer may see teammates' stats, not just their own. */
  canSeeTeam: boolean;
  /** Whether the viewer may hand out team passes: owners, where members don't already see everyone. */
  canShare: boolean;
  /**
   * A team pass kept on this browser for the organization, when the viewer isn't an owner.
   * `forViewer` false means it names someone else and grants nothing.
   */
  pass: { by: string; to: string; expiresAt: number; forViewer: boolean } | null;
}

const orgKey = (session: Session, orgLogin: string) => `${ns(session)}:org:${orgLogin.toLowerCase()}`;

export async function getOrgAccess(session: Session, orgLogin: string): Promise<OrgAccess> {
  const config = getConfig();
  if (session.access === "personal") throw new AccessError("needs-org-access");
  if (config.allowedOrgs && !config.allowedOrgs.includes(orgLogin.toLowerCase())) throw new AccessError("org-not-allowed");

  const [viewer, org] = await Promise.all([
    getViewer(session),
    cached(orgKey(session, orgLogin), 10 * MINUTE, () => source(session).fetchOrganization(session.token, orgLogin)),
  ]);
  if (!org) {
    // Not kept: "can't see it" usually means "not approved yet", and approving should work at once.
    forget(orgKey(session, orgLogin));
    throw new AccessError("org-not-found");
  }
  if (!org.viewerIsAMember) throw new AccessError("not-a-member");

  const isAdmin = org.viewerCanAdminister;
  const everyone = config.dashboardAccess === "members";
  if (isAdmin || everyone) return { org, viewer, isAdmin, canSeeTeam: true, canShare: isAdmin && !everyone, pass: null };

  const kept = await readTeamPass(org.login, session.provider);
  const forViewer = passGrants(kept, org.login, viewer.login, session.provider);
  const pass = kept && { by: kept.by, to: kept.to, expiresAt: kept.expiresAt, forViewer };
  return { org, viewer, isAdmin, canSeeTeam: forViewer, canShare: false, pass };
}

/**
 * The team's numbers. With team access, everyone by name; without it, the
 * viewer's own row by name and everyone else's numbers anonymously.
 */
export async function getTeam(
  session: Session,
  orgLogin: string,
  year: number,
): Promise<{ access: OrgAccess; members: (TeamMemberStats & MaskFlags)[] }> {
  const access = await getOrgAccess(session, orgLogin);
  const members = await cached(`${ns(session)}:team:${access.org.login.toLowerCase()}:${year}`, 15 * MINUTE, () =>
    source(session).fetchTeamStats(session.token, access.org, year),
  );
  return { access, members: maskRows(members, access.viewer.login, access.canSeeTeam) };
}

/**
 * A wrap for `login`, scoped to `orgLogin` when given. People can always open
 * their own wrap; opening a teammate's needs team access.
 */
export async function getWrap(
  session: Session,
  orgLogin: string | null,
  login: string,
  year: number,
): Promise<{ wrap: Wrap; access: OrgAccess | null }> {
  const viewer = await getViewer(session);
  const isSelf = viewer.login.toLowerCase() === login.toLowerCase();

  let access: OrgAccess | null = null;
  if (orgLogin) {
    access = await getOrgAccess(session, orgLogin);
    if (!isSelf && !access.canSeeTeam) throw new AccessError("admins-only");
  } else if (!isSelf) {
    throw new AccessError("admins-only");
  }

  const key = `${ns(session)}:wrap:${orgLogin?.toLowerCase() ?? "*"}:${login.toLowerCase()}:${year}`;
  const { schedule, branches } = getConfig();
  const raw = await cached(key, 15 * MINUTE, () =>
    source(session).fetchActivity(session.token, login, year, access ? { id: access.org.id, login: access.org.login } : null, branches),
  );
  if (!raw) throw new AccessError("user-not-found");

  return { wrap: computeWrap(raw, { schedule, branches, today: new Date().toISOString().slice(0, 10) }), access };
}

// ---------------------------------------------------------------- projects

/** The organization's repositories active in `year`, and the projects found in their names. */
export async function getProjects(
  session: Session,
  orgLogin: string,
  year: number,
): Promise<{ access: OrgAccess; repos: OrgRepository[]; projects: ProjectGroup[] }> {
  const access = await getOrgAccess(session, orgLogin);
  const repos = await cached(`${ns(session)}:repos:${access.org.login.toLowerCase()}:${year}`, 15 * MINUTE, () =>
    source(session).fetchOrgRepositories(session.token, access.org.login, year),
  );
  return { access, repos, projects: groupRepositories(repos) };
}

async function loadProject(session: Session, orgLogin: string, slug: string, reposParam: string | undefined, year: number) {
  const { access, repos } = await getProjects(session, orgLogin, year);
  const project = resolveProject(slug, reposParam, repos);
  if (!project) throw new AccessError("project-not-found");
  const { branches } = getConfig();
  const activity: ProjectActivity = await cached(
    `${ns(session)}:project:${access.org.login.toLowerCase()}:${year}:${project.repos.join(",").toLowerCase()}`,
    15 * MINUTE,
    () => source(session).fetchProjectActivity(session.token, access.org.login, project, year, branches),
  );
  return { access, project, activity };
}

/** A project's dashboard and team wrap. Without team access, other people are anonymous. */
export async function getProject(
  session: Session,
  orgLogin: string,
  slug: string,
  reposParam: string | undefined,
  year: number,
): Promise<{ access: OrgAccess; project: ProjectGroup; activity: ProjectActivity; stats: ProjectStats }> {
  const access = await getOrgAccess(session, orgLogin);
  const loaded = await loadProject(session, orgLogin, slug, reposParam, year);
  const stats = computeProjectStats(loaded.activity, getConfig().schedule);
  if (access.canSeeTeam) return { ...loaded, stats: { ...stats, members: maskRows(stats.members, access.viewer.login, true) } };
  // Commits and pull requests name their authors: without team access, pages only get the totals.
  const activity = { ...loaded.activity, commits: [], mergedPullRequests: [], openPullRequests: [] };
  const biggest = stats.biggestPullRequest && { ...stats.biggestPullRequest, author: null, reviews: [] };
  return {
    ...loaded,
    activity,
    stats: { ...stats, biggestPullRequest: biggest, members: maskRows(stats.members, access.viewer.login, false) },
  };
}

/** One person's wrap for one project. People can always open their own. */
export async function getProjectWrap(
  session: Session,
  orgLogin: string,
  login: string,
  slug: string,
  reposParam: string | undefined,
  year: number,
): Promise<{ wrap: Wrap; project: ProjectGroup }> {
  const viewer = await getViewer(session);
  const access = await getOrgAccess(session, orgLogin);
  if (viewer.login.toLowerCase() !== login.toLowerCase() && !access.canSeeTeam) throw new AccessError("admins-only");

  const { project, activity } = await loadProject(session, orgLogin, slug, reposParam, year);
  const today = new Date().toISOString().slice(0, 10);
  const raw = personalProjectActivity(activity, login, today);
  if (!raw) throw new AccessError("not-in-project");
  const { schedule, branches } = getConfig();
  return { wrap: computeWrap(raw, { schedule, branches, today }), project };
}

// ---------------------------------------------------------------- public lookups

const LOOKUPS_PER_VISITOR = { limit: 8, windowMs: 10 * MINUTE };
const LOOKUPS_OVERALL = { limit: 60, windowMs: 60 * MINUTE };

let publicTokenCheck: Promise<boolean> | null = null;

/**
 * The public lookup token may only read public data. GitHub reports a classic
 * token's scopes in X-OAuth-Scopes: it must be present and empty. Fine-grained
 * tokens don't report what they can reach, so they are refused rather than trusted.
 */
function publicTokenIsSafe(token: string): Promise<boolean> {
  publicTokenCheck ??= fetch("https://api.github.com/", {
    headers: { Authorization: `bearer ${token}`, "User-Agent": "org-wrapped" },
    cache: "no-store",
  })
    .then((response) => {
      const scopes = response.headers.get("x-oauth-scopes");
      const safe = response.ok && scopes !== null && scopes.trim() === "";
      if (!safe) console.error("GITHUB_PUBLIC_TOKEN must be a classic token with no scopes; public lookups are off.");
      return safe;
    })
    .catch(() => {
      publicTokenCheck = null; // a network blip shouldn't switch lookups off for good
      return false;
    });
  return publicTokenCheck;
}

let gitlabTokenCheck: { token: string; safe: Promise<boolean> } | null = null;

/** The GitLab lookup token, checked once per process (and again if it changes or GitLab was unreachable). */
function gitlabTokenIsSafe(token: string): Promise<boolean> {
  if (gitlabTokenCheck?.token !== token) {
    const safe = publicTokenProblem(token)
      .then((problem) => {
        if (problem) console.error(`GITLAB_PUBLIC_TOKEN can't be used: ${problem}. GitLab username lookups are off.`);
        return !problem;
      })
      .catch(() => {
        gitlabTokenCheck = null; // a network blip shouldn't switch lookups off for good
        return false;
      });
    gitlabTokenCheck = { token, safe };
  }
  return gitlabTokenCheck.safe;
}

/** Whether GitLab username lookups are configured (whether the token is safe is checked on use). */
export function gitlabLookupsOn(): boolean {
  return !!getConfig().gitlab?.publicToken;
}

/**
 * Anyone's wrap from public GitHub activity, by username, without signing in. `recheckPrivate` is
 * the head-to-head rematch: a cached year that showed no private work is fetched again, in case
 * the person just switched private contributions on. It still counts against the lookup limits.
 * With `provider` "gitlab", the same from public GitLab activity.
 */
export async function getPublicWrap(
  login: string,
  year: number,
  visitor: string,
  recheckPrivate = false,
  provider: Provider = "github",
): Promise<Wrap> {
  if (provider === "gitlab") return getPublicGitLabWrap(login, year, visitor);
  const { publicToken, schedule, branches, featuredProfiles } = getConfig();
  if (!publicToken || !(await publicTokenIsSafe(publicToken))) throw new AccessError("lookup-off");

  const key = `public:${login.toLowerCase()}:${year}`;
  // The landing page shows featured people to everyone: they must not use up a visitor's allowance.
  const featured = featuredProfiles.includes(login.toLowerCase());
  if (recheckPrivate && isCached(key)) {
    const previous = await cached(key, 60 * MINUTE, () => fetchActivity(publicToken, login, year, null, branches));
    if (previous && previous.totals.restricted === 0) forget(key);
  }
  if (!isCached(key)) {
    if (!featured && !allow(`visitor:${visitor}`, LOOKUPS_PER_VISITOR.limit, LOOKUPS_PER_VISITOR.windowMs))
      throw new AccessError("lookup-busy");
    if (!allow("all", LOOKUPS_OVERALL.limit, LOOKUPS_OVERALL.windowMs)) throw new AccessError("lookup-busy");
  }
  const raw = await cached(key, 60 * MINUTE, () => fetchActivity(publicToken, login, year, null, branches));
  if (!raw) throw new AccessError("user-not-found");
  return computeWrap(raw, { schedule, branches, today: new Date().toISOString().slice(0, 10) });
}

/** A GitLab user's wrap from public activity. Shares the GitHub lookups' limits. */
async function getPublicGitLabWrap(login: string, year: number, visitor: string): Promise<Wrap> {
  const { gitlab, schedule, branches } = getConfig();
  const token = gitlab?.publicToken;
  if (!token || !(await gitlabTokenIsSafe(token))) throw new AccessError("lookup-off");

  const key = `public:gitlab:${login.toLowerCase()}:${year}`;
  if (!isCached(key)) {
    if (!allow(`visitor:${visitor}`, LOOKUPS_PER_VISITOR.limit, LOOKUPS_PER_VISITOR.windowMs)) throw new AccessError("lookup-busy");
    if (!allow("all", LOOKUPS_OVERALL.limit, LOOKUPS_OVERALL.windowMs)) throw new AccessError("lookup-busy");
  }
  const raw = await cached(key, 60 * MINUTE, () => GitLab.fetchActivity(token, login, year, null));
  if (!raw) throw new AccessError("user-not-found");
  return computeWrap(raw, { schedule, branches, today: new Date().toISOString().slice(0, 10) });
}

/** Who the landing page features, when username lookups are on. */
export function getFeatured(): string[] {
  const { publicToken, featuredProfiles } = getConfig();
  return publicToken ? featuredProfiles : [];
}

/** Organizations to invite a personally signed-in person to see their rank in. Never fails a page. */
export async function getTeamInvite(session: Session): Promise<PublicOrg[]> {
  // Public organizations are a GitHub lookup; GitLab sign-ins already see their groups.
  if (session.provider !== "github") return [];
  const { allowedOrgs } = getConfig();
  const viewer = await getViewer(session).catch(() => null);
  if (!viewer) return [];
  const orgs = await cached(`${ns(session)}:public-orgs`, 60 * MINUTE, () => fetchPublicOrgs(session.token, viewer.login)).catch(() => []);
  return orgs.filter((o) => !allowedOrgs || allowedOrgs.includes(o.login.toLowerCase()));
}
