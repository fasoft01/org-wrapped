import "server-only";
import type { Member, Organization, TeamMemberStats, Viewer, ViewerOrg } from "../github/fetchers";
import { GitHubError, mapLimit } from "../github/client";
import { addressToGroup, groupToAddress, yearRange } from "../github/validate";
import { calendarSummary, fullYearCalendar } from "../wrap/team-calendar";
import type { RawActivity, RawCommit, RawPullRequest, RawRecognition, RawRepositoryContribution, RawReview } from "../wrap/types";
import { avatarVia, contributionCalendar, gql, rest, restAll, restCount } from "./client";

/**
 * GitLab's side of the same shapes the GitHub fetchers produce, so the wrap engine, cards and
 * leaderboards work unchanged. Where GitLab has no equivalent the field is left at zero or out:
 * there is no "private contributions" count, no badges and no branch picture.
 *
 *  - organization = group (subgroups included); owner = access level 50
 *  - pull request = merge request; review = an approval, or comments on someone else's
 *  - the contribution calendar is rebuilt from the person's events (GitLab keeps three years)
 */

// Caps that keep one wrap to a few dozen calls. When hit, the wrap says its detail is a sample.
const MAX_EVENT_PAGES = 20; // 2,000 events
const MAX_TEAM_EVENT_PAGES = 10;
const MAX_REPOS_FOR_COMMITS = 12;
const MAX_COMMIT_PAGES_PER_REPO = 5;
const MAX_MR_PAGES = 10;
/** Merge requests whose author is looked up for reviews, and whose line counts are read. */
const MAX_MR_LOOKUPS = 300;
const OWNER = 50;

// ------------------------------------------------------------------ shapes

interface GLUser {
  id: number;
  username: string;
  name: string;
  avatar_url: string | null;
  state?: string;
  email?: string | null;
  commit_email?: string | null;
  public_email?: string | null;
  followers?: number;
}

interface GLGroup {
  id: number;
  name: string;
  full_name?: string;
  full_path: string;
  avatar_url: string | null;
  parent_id: number | null;
}

interface GLMember extends GLUser {
  access_level: number;
}

export interface GLEvent {
  project_id: number | null;
  action_name: string;
  target_type: string | null;
  target_iid: number | null;
  created_at: string;
  push_data?: { commit_count: number; ref_type?: string } | null;
  note?: { noteable_type: string | null; noteable_iid: number | null } | null;
}

interface GLMergeRequest {
  iid: number;
  project_id: number;
  title: string;
  web_url: string;
  state: "opened" | "closed" | "merged" | "locked";
  created_at: string;
  merged_at: string | null;
  closed_at: string | null;
  target_branch: string;
  references?: { full?: string };
}

interface GLCommit {
  id: string;
  title: string;
  authored_date: string;
  author_name: string;
  author_email: string;
  web_url: string;
  stats?: { additions: number; deletions: number };
}

interface ProjectInfo {
  fullPath: string;
  webUrl: string;
  isPrivate: boolean;
  language: { name: string; color: string | null } | null;
}

const enc = encodeURIComponent;

/** The span the events API takes: dates either side of the year, both exclusive. */
export function eventWindow(year: number, now = new Date()): { after: string; before: string; lastDate: string } {
  const range = yearRange(year, now);
  const shift = (date: string, days: number) => {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  return { after: shift(range.fromDate, -1), before: shift(range.toDate, 1), lastDate: range.toDate };
}

// ----------------------------------------------------------------- viewer

/** The signed-in person and the groups they're in, outermost first (a subgroup shows under its parent). */
export async function fetchViewer(token: string): Promise<Viewer> {
  const me = await rest<GLUser>(token, "/user");
  if (!me) throw new GitHubError("unauthorized", "Your GitLab session expired. Sign in again.", undefined, "gitlab");
  const [groups, owned] = await Promise.all([
    restAll<GLGroup>(token, "/groups", { min_access_level: 10, order_by: "name" }, 5),
    restAll<GLGroup>(token, "/groups", { min_access_level: OWNER }, 5),
  ]);
  return {
    login: me.username,
    name: me.name || null,
    avatarUrl: avatarVia(me.avatar_url),
    organizations: outermostGroups(groups.items, new Set(owned.items.map((g) => g.id))),
  };
}

/** Groups whose parent isn't in the list too: one entry per tree the person belongs to. */
export function outermostGroups(groups: GLGroup[], ownedIds: Set<number>): ViewerOrg[] {
  const ids = new Set(groups.map((g) => g.id));
  return groups
    .filter((g) => g.parent_id === null || !ids.has(g.parent_id))
    .map((g) => ({
      login: groupToAddress(g.full_path),
      name: g.full_name ?? g.name,
      avatarUrl: avatarVia(g.avatar_url),
      viewerCanAdminister: ownedIds.has(g.id),
    }));
}

// ------------------------------------------------------------ organization

/** The group (by its address form) and all its members, inherited ones included; null when it can't be seen. */
export async function fetchOrganization(token: string, address: string): Promise<Organization | null> {
  const [group, me] = await Promise.all([
    rest<GLGroup>(token, `/groups/${enc(addressToGroup(address))}`, { with_projects: false }),
    rest<GLUser>(token, "/user"),
  ]);
  if (!group) return null;
  if (!me) throw new GitHubError("unauthorized", "Your GitLab session expired. Sign in again.", undefined, "gitlab");
  const { items } = await restAll<GLMember>(token, `/groups/${group.id}/members/all`, {}, 20);
  const members = uniqueActive(items);
  const self = members.find((m) => m.id === me.id);
  return {
    id: String(group.id),
    login: groupToAddress(group.full_path),
    name: group.full_name ?? group.name,
    avatarUrl: avatarVia(group.avatar_url),
    viewerCanAdminister: (self?.access_level ?? 0) >= OWNER,
    viewerIsAMember: !!self,
    members: members.map(toMember),
  };
}

function uniqueActive(members: GLMember[]): GLMember[] {
  const byId = new Map<number, GLMember>();
  for (const m of members) {
    if (m.state && m.state !== "active") continue;
    const known = byId.get(m.id);
    if (!known || m.access_level > known.access_level) byId.set(m.id, m);
  }
  return [...byId.values()];
}

const toMember = (m: GLUser): Member => ({ login: m.username, name: m.name || null, avatarUrl: avatarVia(m.avatar_url), email: null });

/** Ids of every project in the group and its subgroups: events are filtered to these. */
async function groupProjectIds(token: string, groupId: string): Promise<Set<number>> {
  const { items } = await restAll<{ id: number }>(token, `/groups/${groupId}/projects`, { include_subgroups: true, simple: true }, 20);
  return new Set(items.map((p) => p.id));
}

// ---------------------------------------------------------------- events

async function fetchEvents(token: string, user: string | number, year: number, maxPages: number) {
  const { after, before } = eventWindow(year);
  return restAll<GLEvent>(token, `/users/${enc(String(user))}/events`, { after, before }, maxPages);
}

const isPush = (e: GLEvent) => e.action_name.startsWith("pushed") && (e.push_data?.ref_type ?? "branch") === "branch";
const isApproval = (e: GLEvent) => e.action_name === "approved" && e.target_type === "MergeRequest";
const isMrComment = (e: GLEvent) => e.action_name === "commented on" && e.note?.noteable_type === "MergeRequest";
const isIssueOpened = (e: GLEvent) => e.action_name === "opened" && e.target_type === "Issue";
const isMrOpened = (e: GLEvent) => e.action_name === "opened" && e.target_type === "MergeRequest";
const reviewedIid = (e: GLEvent) => (isApproval(e) ? e.target_iid : (e.note?.noteable_iid ?? null));

/**
 * What a day's events add to the calendar, the way GitHub counts contributions: each commit pushed,
 * each merge request or issue opened, each approval and each review comment.
 */
export function contributionCount(e: GLEvent): number {
  if (isPush(e)) return e.push_data?.commit_count ?? 0;
  return isMrOpened(e) || isIssueOpened(e) || isApproval(e) || isMrComment(e) ? 1 : 0;
}

export function calendarFrom(events: GLEvent[], year: number, lastDate: string, extra: Map<string, number> = new Map()) {
  const counts = new Map(extra);
  for (const e of events) {
    const n = contributionCount(e);
    if (n > 0) counts.set(e.created_at.slice(0, 10), (counts.get(e.created_at.slice(0, 10)) ?? 0) + n);
  }
  return fullYearCalendar(year, lastDate, counts);
}

const DAY_MS = 86_400_000;
const shiftDay = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * Private contributions per day, the way GitHub reports them: counts without details. GitLab's
 * profile calendar counts every contribution (one per event), private ones too when the person
 * allows it; whatever it counts beyond the events this token can see is private work.
 *
 * The calendar covers the last year only, so days before that are left alone. Its days follow the
 * person's time zone and events are in UTC, so a visible event can land a day off: a day where the
 * calendar counts fewer than were seen absorbs the surplus of the days either side, rather than
 * counting that event again as private.
 */
export function privateContributions(
  calendar: Record<string, number>,
  visible: GLEvent[],
  year: number,
  today: string,
): Map<string, number> {
  const from = [`${year}-01-01`, shiftDay(today, -364)].sort()[1];
  const to = [`${year}-12-31`, today].sort()[0];
  const seen = new Map<string, number>();
  for (const e of visible) {
    const date = e.created_at.slice(0, 10);
    seen.set(date, (seen.get(date) ?? 0) + 1);
  }
  const extra = new Map<string, number>();
  for (let date = from; date <= to; date = shiftDay(date, 1)) {
    const more = (calendar[date] ?? 0) - (seen.get(date) ?? 0);
    if (more > 0) extra.set(date, more);
  }
  for (const [date, count] of seen) {
    let surplus = count - (calendar[date] ?? 0);
    for (const near of [shiftDay(date, -1), shiftDay(date, 1)]) {
      const take = Math.min(surplus, extra.get(near) ?? 0);
      if (take <= 0) continue;
      surplus -= take;
      if (extra.get(near) === take) extra.delete(near);
      else extra.set(near, extra.get(near)! - take);
    }
  }
  return extra;
}

// ------------------------------------------------------------------ team

/** Leaderboard numbers for every member, from their events in the group's projects and their merge requests. */
export async function fetchTeamStats(token: string, org: Organization, year: number): Promise<TeamMemberStats[]> {
  const range = yearRange(year);
  const { lastDate } = eventWindow(year);
  const projects = await groupProjectIds(token, org.id);
  const mrs = `/groups/${org.id}/merge_requests`;

  return mapLimit(org.members, 3, async (member): Promise<TeamMemberStats> => {
    const [events, authored, openNow] = await Promise.all([
      fetchEvents(token, member.login, year, MAX_TEAM_EVENT_PAGES).then((r) =>
        r.items.filter((e) => e.project_id !== null && projects.has(e.project_id)),
      ),
      restAll<GLMergeRequest>(
        token,
        mrs,
        { author_username: member.login, scope: "all", state: "all", created_after: range.from, created_before: range.to },
        5,
      ).then((r) => r.items),
      restCount(token, mrs, { author_username: member.login, scope: "all", state: "opened" }),
    ]);
    const own = new Set(authored.map((m) => `${m.project_id}:${m.iid}`));
    const reviewed = new Set(
      events
        .filter((e) => isApproval(e) || isMrComment(e))
        .map((e) => `${e.project_id}:${reviewedIid(e)}`)
        .filter((key) => !own.has(key)),
    );
    return {
      ...member,
      commits: events.filter(isPush).reduce((sum, e) => sum + (e.push_data?.commit_count ?? 0), 0),
      pullRequests: authored.length,
      mergedPullRequests: authored.filter((m) => m.state === "merged").length,
      reviews: events.filter((e) => isApproval(e) || isMrComment(e)).length,
      reviewedForOthers: reviewed.size,
      openPullRequests: openNow,
      abandonedPullRequests: authored.filter((m) => m.state === "closed").length,
      issues: events.filter(isIssueOpened).length,
      restricted: 0,
      ...calendarSummary(calendarFrom(events, year, lastDate)),
    };
  });
}

// -------------------------------------------------------------- activity

/**
 * Everything one wrap needs, scoped to one group when `org` is given (its address form and id).
 * Null when there is no such user.
 */
export async function fetchActivity(
  token: string,
  login: string,
  year: number,
  org: { id: string; login: string } | null,
): Promise<RawActivity | null> {
  const [found, me] = await Promise.all([rest<GLUser[]>(token, "/users", { username: login }), rest<GLUser>(token, "/user")]);
  const user = found?.find((u) => u.username.toLowerCase() === login.toLowerCase());
  if (!user) return null;
  // Only someone's own sign-in shows their private email addresses, which their commits may use.
  const self = me?.id === user.id ? me : null;

  const range = yearRange(year);
  const { lastDate } = eventWindow(year);
  const scope = org ? await groupProjectIds(token, org.id) : null;
  const eventResult = await fetchEvents(token, user.id, year, MAX_EVENT_PAGES);
  const events = eventResult.items.filter((e) => e.project_id !== null && (!scope || scope.has(e.project_id)));

  const pushesByProject = new Map<number, number>();
  for (const e of events.filter(isPush))
    pushesByProject.set(e.project_id!, (pushesByProject.get(e.project_id!) ?? 0) + (e.push_data?.commit_count ?? 0));
  const reviewEvents = events.filter((e) => (isApproval(e) || isMrComment(e)) && reviewedIid(e) !== null);
  const projectIds = [...new Set([...pushesByProject.keys(), ...reviewEvents.map((e) => e.project_id!)])];

  const missing: string[] = [];
  const projects = await optional("repositories", missing, new Map<number, ProjectInfo>(), () => fetchProjects(token, projectIds));
  const nameOf = (id: number) => projects.get(id)?.fullPath ?? `project-${id}`;

  const busiest = [...pushesByProject.entries()].sort((a, b) => b[1] - a[1]);
  const authors = authorKeys(user, self);
  const [commitResults, pullRequests, recognition] = await Promise.all([
    mapLimit(busiest.slice(0, MAX_REPOS_FOR_COMMITS), 3, ([id]) =>
      optional("commit details", missing, { commits: [] as RawCommit[], truncated: false }, () =>
        fetchCommits(token, id, nameOf(id), authors, range),
      ),
    ),
    optional("pull requests", missing, { items: [] as RawPullRequest[], truncated: false }, () =>
      fetchMergeRequests(token, user.username, org, range),
    ),
    fetchRecognition(token, user).catch(() => undefined),
  ]);

  const repositories: RawRepositoryContribution[] = busiest.map(([id, pushed], i) => {
    const info = projects.get(id);
    const read = commitResults[i];
    // Commits read in full are exact; pushes can count a commit twice (pushed to two branches).
    const commits = read && !read.truncated && read.commits.length > 0 ? read.commits.length : pushed;
    return { name: nameOf(id), url: info?.webUrl ?? "", isPrivate: info?.isPrivate ?? true, language: info?.language ?? null, commits };
  });

  const reviews = await optional("reviews", missing, [] as RawReview[], () => reviewsFrom(token, reviewEvents, nameOf, user.username));

  // Someone else's wrap only shows what this token can see: add the private work their profile
  // counts (if they allow it). Not for a group's wrap (the calendar spans everything they do), not
  // for their own sign-in (it sees their private work already), and not when the events ran out
  // (unseen public events would pass for private ones).
  const privately =
    !self && !org && !eventResult.truncated
      ? await contributionCalendar(user.username)
          .then((calendar) =>
            calendar
              ? privateContributions(calendar, eventResult.items, year, new Date().toISOString().slice(0, 10))
              : new Map<string, number>(),
          )
          .catch(() => new Map<string, number>())
      : new Map<string, number>();

  return {
    user: { login: user.username, name: user.name || null, avatarUrl: avatarVia(user.avatar_url) },
    year,
    provider: "gitlab",
    organization: org?.login ?? null,
    totals: {
      commits: repositories.reduce((sum, r) => sum + r.commits, 0),
      pullRequests: pullRequests.items.length,
      reviews: reviews.length,
      issues: events.filter(isIssueOpened).length,
      restricted: [...privately.values()].reduce((sum, n) => sum + n, 0),
    },
    calendar: calendarFrom(events, year, lastDate, privately),
    repositories,
    commits: commitResults.flatMap((r) => r.commits),
    pullRequests: pullRequests.items,
    reviews,
    recognition,
    truncated:
      eventResult.truncated || pullRequests.truncated || commitResults.some((r) => r.truncated) || busiest.length > MAX_REPOS_FOR_COMMITS,
    missing,
  };
}

/** Same rule as the GitHub fetchers: a part the wrap can do without is left out, not fatal. */
async function optional<T>(part: string, missing: string[], fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof GitHubError && error.kind !== "unknown" && error.kind !== "not-found") throw error;
    console.error(`org-wrapped: GitLab ${part} failed, continuing without it:`, error);
    if (!missing.includes(part)) missing.push(part);
    return fallback;
  }
}

const PROJECTS_QUERY = `query($ids: [ID!], $first: Int) {
  projects(ids: $ids, first: $first) { nodes { id fullPath webUrl visibility languages { name color share } } }
}`;

/** Names, links, visibility and main language of many projects, 50 per query. */
async function fetchProjects(token: string, ids: number[]): Promise<Map<number, ProjectInfo>> {
  type Node = {
    id: string;
    fullPath: string;
    webUrl: string;
    visibility: string;
    languages: { name: string; color: string | null; share: number }[] | null;
  };
  const chunks: number[][] = [];
  for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
  const results = await mapLimit(chunks, 2, (chunk) =>
    gql<{ projects: { nodes: (Node | null)[] } }>(token, PROJECTS_QUERY, {
      ids: chunk.map((id) => `gid://gitlab/Project/${id}`),
      first: chunk.length,
    }),
  );
  const map = new Map<number, ProjectInfo>();
  for (const node of results.flatMap((r) => r.projects.nodes)) {
    if (!node) continue;
    const top = [...(node.languages ?? [])].sort((a, b) => b.share - a.share)[0];
    map.set(Number(node.id.split("/").pop()), {
      fullPath: node.fullPath,
      webUrl: node.webUrl,
      isPrivate: node.visibility !== "public",
      language: top ? { name: top.name, color: top.color } : null,
    });
  }
  return map;
}

/**
 * What a person's commits are signed with: their name, and with their own sign-in their email
 * addresses too. GitLab's author filter matches any of it, so results are checked again here.
 */
export function authorKeys(user: GLUser, self: GLUser | null): { search: string[]; matches: (c: GLCommit) => boolean } {
  const emails = [self?.commit_email, self?.email, self?.public_email, user.public_email]
    .filter((e): e is string => !!e)
    .map((e) => e.toLowerCase());
  const names = [user.name, user.username].filter(Boolean).map((n) => n.toLowerCase());
  const search = [...new Set([user.name, ...emails.slice(0, 1)].filter((s): s is string => !!s))];
  return {
    search,
    matches: (c) => emails.includes(c.author_email.toLowerCase()) || names.includes(c.author_name.toLowerCase()),
  };
}

async function fetchCommits(
  token: string,
  projectId: number,
  repository: string,
  authors: ReturnType<typeof authorKeys>,
  range: { from: string; to: string },
): Promise<{ commits: RawCommit[]; truncated: boolean }> {
  const byId = new Map<string, RawCommit>();
  let truncated = false;
  for (const author of authors.search) {
    const result = await restAll<GLCommit>(
      token,
      `/projects/${projectId}/repository/commits`,
      { since: range.from, until: range.to, author, all: true, with_stats: true },
      MAX_COMMIT_PAGES_PER_REPO,
    );
    truncated ||= result.truncated;
    for (const c of result.items) {
      if (byId.has(c.id) || !authors.matches(c)) continue;
      byId.set(c.id, {
        oid: c.id,
        authoredDate: c.authored_date,
        message: c.title,
        additions: c.stats?.additions ?? 0,
        deletions: c.stats?.deletions ?? 0,
        repository,
        url: c.web_url,
      });
    }
  }
  return { commits: [...byId.values()], truncated };
}

async function fetchMergeRequests(
  token: string,
  username: string,
  org: { id: string } | null,
  range: { from: string; to: string },
): Promise<{ items: RawPullRequest[]; truncated: boolean }> {
  const path = org ? `/groups/${org.id}/merge_requests` : "/merge_requests";
  const { items, truncated } = await restAll<GLMergeRequest>(
    token,
    path,
    { author_username: username, scope: "all", state: "all", created_after: range.from, created_before: range.to },
    MAX_MR_PAGES,
  );
  const prs = items.map((m): RawPullRequest & { key: string } => {
    const repository = projectPathOf(m);
    return {
      key: `${repository}!${m.iid}`,
      number: m.iid,
      title: m.title,
      url: m.web_url,
      repository,
      createdAt: m.created_at,
      mergedAt: m.merged_at,
      closedAt: m.state === "merged" ? m.merged_at : m.closed_at,
      additions: 0,
      deletions: 0,
      baseRefName: m.target_branch,
    };
  });
  // Line counts aren't in the list: read them for the first few hundred, many per query.
  const details = await mergeRequestDetails(
    token,
    prs.slice(0, MAX_MR_LOOKUPS).map((p) => ({ project: p.repository, iid: p.number })),
  ).catch(() => new Map<string, MergeRequestDetail>());
  return {
    items: prs.map(({ key, ...pr }) => ({
      ...pr,
      additions: details.get(key)?.additions ?? 0,
      deletions: details.get(key)?.deletions ?? 0,
    })),
    truncated,
  };
}

/** "acme/api" from a merge request's full reference ("acme/api!12"), or its web address. */
export function projectPathOf(m: Pick<GLMergeRequest, "references" | "web_url" | "iid">): string {
  const full = m.references?.full;
  if (full?.includes("!")) return full.slice(0, full.lastIndexOf("!"));
  const match = /^https?:\/\/[^/]+(?:\/[^/]+)*?\/(.+?)\/-\/merge_requests\/\d+/.exec(m.web_url);
  return match?.[1] ?? "";
}

interface MergeRequestDetail {
  additions: number;
  deletions: number;
  author: string | null;
}

/**
 * Line counts and authors of merge requests, keyed "project/path!iid", up to 10 projects per
 * query. Merge requests GitLab won't show are simply absent.
 */
async function mergeRequestDetails(token: string, refs: { project: string; iid: number }[]): Promise<Map<string, MergeRequestDetail>> {
  const byProject = new Map<string, Set<number>>();
  for (const r of refs) if (r.project) byProject.set(r.project, (byProject.get(r.project) ?? new Set()).add(r.iid));
  const entries = [...byProject.entries()];
  const batches: [string, Set<number>][][] = [];
  for (let i = 0; i < entries.length; i += 10) batches.push(entries.slice(i, i + 10));

  type Node = { iid: string; author: { username: string } | null; diffStatsSummary: { additions: number; deletions: number } | null };
  const map = new Map<string, MergeRequestDetail>();
  await mapLimit(batches, 2, async (batch) => {
    const fields = batch
      .map(
        ([path, iids], i) =>
          `p${i}: project(fullPath: ${JSON.stringify(path)}) { fullPath mergeRequests(iids: ${JSON.stringify([...iids].map(String))}, first: 100) { nodes { iid author { username } diffStatsSummary { additions deletions } } } }`,
      )
      .join("\n");
    const data = await gql<Record<string, { fullPath: string; mergeRequests: { nodes: (Node | null)[] } } | null>>(
      token,
      `query {\n${fields}\n}`,
    );
    for (const project of Object.values(data)) {
      for (const n of project?.mergeRequests.nodes ?? []) {
        if (!n) continue;
        map.set(`${project!.fullPath}!${n.iid}`, {
          additions: n.diffStatsSummary?.additions ?? 0,
          deletions: n.diffStatsSummary?.deletions ?? 0,
          author: n.author?.username ?? null,
        });
      }
    }
  });
  return map;
}

/**
 * Reviews, from approval and comment events on merge requests. An approval is one review; comments
 * on one merge request on one day count as one "commented" review, as GitHub groups them. Comments
 * on the person's own merge requests are conversation, not review, and are left out.
 */
async function reviewsFrom(token: string, events: GLEvent[], nameOf: (id: number) => string, login: string): Promise<RawReview[]> {
  const keyOf = (e: GLEvent) => `${nameOf(e.project_id!)}!${reviewedIid(e)}`;
  const keys = [...new Set(events.map(keyOf))].slice(0, MAX_MR_LOOKUPS);
  const details = await mergeRequestDetails(
    token,
    keys.map((k) => ({ project: k.slice(0, k.lastIndexOf("!")), iid: Number(k.slice(k.lastIndexOf("!") + 1)) })),
  );
  const seenComments = new Set<string>();
  const reviews: RawReview[] = [];
  for (const e of events) {
    const key = keyOf(e);
    const author = details.get(key)?.author ?? null;
    if (isMrComment(e)) {
      if (author?.toLowerCase() === login.toLowerCase()) continue;
      const day = `${key}@${e.created_at.slice(0, 10)}`;
      if (seenComments.has(day)) continue;
      seenComments.add(day);
    }
    reviews.push({
      state: isApproval(e) ? "APPROVED" : "COMMENTED",
      submittedAt: e.created_at,
      pullRequestAuthor: author,
      repository: nameOf(e.project_id!),
    });
  }
  return reviews;
}

/** Stars on the person's own projects and their followers. GitLab has no programs to show as badges. */
async function fetchRecognition(token: string, user: GLUser): Promise<RawRecognition | undefined> {
  type Project = { path_with_namespace: string; web_url: string; star_count: number };
  const [profile, owned] = await Promise.all([
    rest<GLUser>(token, `/users/${user.id}`),
    restAll<Project>(token, `/users/${user.id}/projects`, { order_by: "star_count", sort: "desc", simple: true }, 1),
  ]);
  const projects = owned.items.filter((p) => p.star_count > 0);
  return {
    followers: profile?.followers ?? 0,
    sponsors: 0,
    stars: projects.reduce((sum, p) => sum + p.star_count, 0),
    topRepositories: projects.slice(0, 3).map((p) => ({ name: p.path_with_namespace, url: p.web_url, stars: p.star_count })),
    // GitLab doesn't date its stars.
    starsThisYear: null,
    badges: [],
  };
}
