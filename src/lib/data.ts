import "server-only";
import type { Session } from "./auth/session";
import { cached } from "./cache";
import { getConfig } from "./config";
import {
  fetchActivity,
  fetchOrganization,
  fetchOrgRepositories,
  fetchProjectActivity,
  fetchTeamStats,
  fetchViewer,
  type Organization,
  type TeamMemberStats,
  type Viewer,
} from "./github/fetchers";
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
  | "not-in-project";

/** Thrown when the viewer may not see something; pages turn it into a friendly screen. */
export class AccessError extends Error {
  constructor(public readonly reason: AccessDenial) {
    super(reason);
    this.name = "AccessError";
  }
}

/** The viewer's identity is the cache namespace: two viewers can see different private repos. */
const ns = (session: Session) => session.login || "dev";

export function getViewer(session: Session): Promise<Viewer> {
  return cached(`${ns(session)}:viewer`, 10 * MINUTE, () => fetchViewer(session.token));
}

/** Organizations the viewer belongs to that this deployment allows. */
export async function getViewerOrgs(session: Session) {
  const { allowedOrgs } = getConfig();
  const viewer = await getViewer(session);
  return viewer.organizations.filter((o) => !allowedOrgs || allowedOrgs.includes(o.login.toLowerCase()));
}

export interface OrgAccess {
  org: Organization;
  viewer: Viewer;
  isAdmin: boolean;
  /** Whether the viewer may see teammates' stats, not just their own. */
  canSeeTeam: boolean;
}

export async function getOrgAccess(session: Session, orgLogin: string): Promise<OrgAccess> {
  const config = getConfig();
  if (session.access === "personal") throw new AccessError("needs-org-access");
  if (config.allowedOrgs && !config.allowedOrgs.includes(orgLogin.toLowerCase())) throw new AccessError("org-not-allowed");

  const [viewer, org] = await Promise.all([
    getViewer(session),
    cached(`${ns(session)}:org:${orgLogin.toLowerCase()}`, 10 * MINUTE, () => fetchOrganization(session.token, orgLogin)),
  ]);
  if (!org) throw new AccessError("org-not-found");
  if (!org.viewerIsAMember) throw new AccessError("not-a-member");

  const isAdmin = org.viewerCanAdminister;
  return { org, viewer, isAdmin, canSeeTeam: isAdmin || config.dashboardAccess === "members" };
}

export async function getTeam(
  session: Session,
  orgLogin: string,
  year: number,
): Promise<{ access: OrgAccess; members: TeamMemberStats[] }> {
  const access = await getOrgAccess(session, orgLogin);
  if (!access.canSeeTeam) throw new AccessError("admins-only");
  const members = await cached(`${ns(session)}:team:${access.org.login.toLowerCase()}:${year}`, 15 * MINUTE, () =>
    fetchTeamStats(session.token, access.org, year),
  );
  return { access, members };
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
    fetchActivity(session.token, login, year, access ? { id: access.org.id, login: access.org.login } : null, branches),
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
    fetchOrgRepositories(session.token, access.org.login, year),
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
    () => fetchProjectActivity(session.token, access.org.login, project, year, branches),
  );
  return { access, project, activity };
}

/** A project's dashboard and team wrap: everyone's numbers, so it needs team access. */
export async function getProject(
  session: Session,
  orgLogin: string,
  slug: string,
  reposParam: string | undefined,
  year: number,
): Promise<{ access: OrgAccess; project: ProjectGroup; activity: ProjectActivity; stats: ProjectStats }> {
  const access = await getOrgAccess(session, orgLogin);
  if (!access.canSeeTeam) throw new AccessError("admins-only");
  const loaded = await loadProject(session, orgLogin, slug, reposParam, year);
  return { ...loaded, stats: computeProjectStats(loaded.activity, getConfig().schedule) };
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
