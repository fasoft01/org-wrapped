import "server-only";
import { DEFAULT_BRANCH_NAMES, resolveBranches, type BranchNames } from "../wrap/branches";
import type { OrgRepository, ProjectActivity, ProjectCommit, ProjectGroup, ProjectPullRequest, ProjectRepo } from "../wrap/projects";
import type {
  CalendarDay,
  GitHubBadge,
  RawActivity,
  RawCommit,
  RawPullRequest,
  RawRecognition,
  RawRepositoryContribution,
  RawReview,
  RawUnmergedBranch,
  RepositoryBranches,
  ReviewState,
} from "../wrap/types";
import { GitHubError, graphql, graphqlWithErrors, isGatewayFailure, isOrgRestriction, mapLimit, type GraphQLResponse } from "./client";
import * as Q from "./queries";
import { yearRange } from "./validate";

// Caps that keep one wrap under ~60 GraphQL calls. When hit, the wrap is
// marked `truncated` and the UI says the detail is a sample.
const MAX_REPOS_FOR_COMMITS = 12;
const MAX_COMMIT_PAGES_PER_REPO = 5;
const MAX_REVIEW_PAGES = 10;
const MAX_PR_PAGES = 10;
const TEAM_BATCH_SIZE = 6;

interface Connection<T> {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: (T | null)[];
}

/**
 * Runs a part of a wrap that the rest can do without. If it fails for a reason the
 * person can't fix by acting (an odd response, a timeout), the wrap is built without
 * it and `missing` names it. An expired sign-in, a rate limit or SSO still stop
 * everything: those need the person, and a half-empty wrap would hide that.
 */
async function optional<T>(part: string, missing: string[], fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof GitHubError && error.kind !== "unknown" && error.kind !== "not-found") throw error;
    console.error(`org-wrapped: ${part} failed, continuing without it:`, error);
    missing.push(part);
    return fallback;
  }
}

/**
 * The entries GitHub could actually return. A list can hold nulls where an item
 * exists but can't be read (a deleted pull request, a repo the token can't see).
 */
function present<T>(nodes: readonly (T | null | undefined)[] | null | undefined): T[] {
  return (nodes ?? []).filter((n): n is T => n != null);
}

// ---------------------------------------------------------------- viewer

export interface ViewerOrg {
  login: string;
  name: string | null;
  avatarUrl: string;
  viewerCanAdminister: boolean;
}

export interface Viewer {
  login: string;
  name: string | null;
  avatarUrl: string;
  organizations: ViewerOrg[];
}

/**
 * The profile and, when the token may see them, the organizations. They are separate queries
 * because a personal sign-in (read:user only) is refused the organizations, and GitHub then
 * fails the whole query: the profile must never depend on them.
 */
export async function fetchViewer(token: string): Promise<Viewer> {
  const [profile, organizations] = await Promise.all([
    graphql<{ viewer: Omit<Viewer, "organizations"> }>(token, Q.VIEWER),
    graphql<{ viewer: { organizations: { nodes: (ViewerOrg | null)[] } | null } | null }>(token, Q.VIEWER_ORGANIZATIONS)
      .then((data) => (data.viewer?.organizations?.nodes ?? []).filter((o): o is ViewerOrg => o !== null))
      .catch((error: unknown) => {
        // Expired or revoked sign-ins must still surface; only a missing scope means "no organizations".
        if (error instanceof GitHubError && error.kind === "unauthorized") throw error;
        return [];
      }),
  ]);
  return { ...profile.viewer, organizations };
}

// ---------------------------------------------------------- organization

export interface Member {
  login: string;
  name: string | null;
  avatarUrl: string;
  /** Public profile email; empty when they keep it private. */
  email?: string | null;
}

export interface Organization {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string;
  viewerCanAdminister: boolean;
  viewerIsAMember: boolean;
  members: Member[];
}

type OrgPage = Omit<Organization, "members"> & { membersWithRole: Connection<Member> & { totalCount: number } };

/** The organization and all its members, or null when it doesn't exist or the viewer can't see it. */
function errorKind(errors: NonNullable<GraphQLResponse<unknown>["errors"]>): "forbidden" | "unknown" {
  return errors.some((e) => e.type === "FORBIDDEN") ? "forbidden" : "unknown";
}

export async function fetchOrganization(token: string, org: string): Promise<Organization | null> {
  const members: Member[] = [];
  let after: string | null = null;
  let head: Omit<Organization, "members"> | null = null;
  do {
    const response: GraphQLResponse<{ organization: OrgPage | null }> = await graphqlWithErrors(token, Q.ORGANIZATION, { org, after });
    const { data, errors } = response;
    if (!data?.organization) {
      // GitHub answers a refused organization with null plus the reason: pass the reason on, so the
      // page says the app isn't added (or approved) there, not that the name is wrong.
      const reason = errors?.[0]?.message;
      if (isOrgRestriction(errors)) throw new GitHubError("restricted", reason ?? "Organization access restricted.");
      if (errors?.some((e) => e.type !== "NOT_FOUND")) throw new GitHubError(errorKind(errors), reason ?? "GitHub refused the request.");
      return null;
    }
    const { membersWithRole, ...rest }: OrgPage = data.organization;
    head = rest;
    members.push(...present(membersWithRole.nodes));
    after = membersWithRole.pageInfo.hasNextPage ? membersWithRole.pageInfo.endCursor : null;
  } while (after);
  return { ...head, members };
}

// ------------------------------------------------------------------ team

export interface TeamMemberStats extends Member {
  commits: number;
  pullRequests: number;
  mergedPullRequests: number;
  reviews: number;
  reviewedForOthers: number;
  /** Pull requests open right now, whenever they were opened. */
  openPullRequests: number;
  /** Pull requests opened this year and closed without merging. */
  abandonedPullRequests: number;
  issues: number;
  restricted: number;
  activeDays: number;
  longestStreak: number;
  /** Contributions per month, index 0 = January. */
  months: number[];
}

interface ContributionTotals {
  totalCommitContributions: number;
  totalPullRequestContributions: number;
  totalPullRequestReviewContributions: number;
  totalIssueContributions: number;
  restrictedContributionsCount: number;
  contributionCalendar: { weeks: { contributionDays: { date: string; contributionCount: number }[] }[] };
}

/** Leaderboard numbers for every member, a few members per GraphQL call. */
export async function fetchTeamStats(token: string, org: Organization, year: number): Promise<TeamMemberStats[]> {
  const range = yearRange(year);
  const batches: Member[][] = [];
  for (let i = 0; i < org.members.length; i += TEAM_BATCH_SIZE) batches.push(org.members.slice(i, i + TEAM_BATCH_SIZE));

  const results = await mapLimit(batches, 2, async (batch) => {
    const variables: Record<string, string> = { orgId: org.id, from: range.from, to: range.to };
    batch.forEach((m, i) => {
      variables[`l${i}`] = m.login;
      variables[`m${i}`] = `is:pr is:merged author:${m.login} org:${org.login} merged:${range.fromDate}..${range.toDate}`;
      variables[`r${i}`] = `is:pr reviewed-by:${m.login} -author:${m.login} org:${org.login} created:${range.fromDate}..${range.toDate}`;
      variables[`o${i}`] = `is:pr is:open author:${m.login} org:${org.login}`;
      variables[`a${i}`] = `is:pr is:closed is:unmerged author:${m.login} org:${org.login} created:${range.fromDate}..${range.toDate}`;
    });
    type Batch = Record<string, { contributionsCollection: ContributionTotals } | { issueCount: number } | null>;
    const data = await graphql<Batch>(token, Q.teamBatch(batch.length), variables);

    return batch.map((member, i): TeamMemberStats => {
      const user = data[`u${i}`] as { contributionsCollection: ContributionTotals } | null;
      const c = user?.contributionsCollection;
      const calendar = c ? flattenCalendar(c.contributionCalendar) : [];
      return {
        ...member,
        commits: c?.totalCommitContributions ?? 0,
        pullRequests: c?.totalPullRequestContributions ?? 0,
        mergedPullRequests: (data[`m${i}`] as { issueCount: number } | null)?.issueCount ?? 0,
        reviews: c?.totalPullRequestReviewContributions ?? 0,
        reviewedForOthers: (data[`r${i}`] as { issueCount: number } | null)?.issueCount ?? 0,
        openPullRequests: (data[`o${i}`] as { issueCount: number } | null)?.issueCount ?? 0,
        abandonedPullRequests: (data[`a${i}`] as { issueCount: number } | null)?.issueCount ?? 0,
        issues: c?.totalIssueContributions ?? 0,
        restricted: c?.restrictedContributionsCount ?? 0,
        ...calendarSummary(calendar),
      };
    });
  });
  return results.flat();
}

function calendarSummary(days: CalendarDay[]): Pick<TeamMemberStats, "activeDays" | "longestStreak" | "months"> {
  const months = new Array<number>(12).fill(0);
  let activeDays = 0;
  let streak = 0;
  let longestStreak = 0;
  for (const day of days) {
    months[Number(day.date.slice(5, 7)) - 1] += day.count;
    if (day.count > 0) {
      activeDays++;
      longestStreak = Math.max(longestStreak, ++streak);
    } else {
      streak = 0;
    }
  }
  return { activeDays, longestStreak, months };
}

// ----------------------------------------------------------- recognition

interface RecognitionResult {
  user: {
    followers: { totalCount: number };
    sponsors: { totalCount: number };
    isGitHubStar: boolean;
    isCampusExpert: boolean;
    isBountyHunter: boolean;
    isDeveloperProgramMember: boolean;
    hasSponsorsListing: boolean;
    repositories: { nodes: ({ nameWithOwner: string; url: string; stargazerCount: number } | null)[] };
  } | null;
}

interface RecentStarsResult {
  user: { repositories: { nodes: ({ stargazers: { edges: { starredAt: string }[] } } | null)[] } } | null;
}

const STAR_PAGE = 100;

export async function fetchRecognition(token: string, login: string, year: number): Promise<RawRecognition | undefined> {
  const [data, recent] = await Promise.all([
    graphql<RecognitionResult>(token, Q.USER_RECOGNITION, { login }),
    graphql<RecentStarsResult>(token, Q.USER_RECENT_STARS, { login }).catch(() => null),
  ]);
  const u = data.user;
  if (!u) return undefined;

  const repos = u.repositories.nodes.filter((r): r is NonNullable<typeof r> => r !== null);
  const badges: GitHubBadge[] = [];
  if (u.isGitHubStar) badges.push("github-star");
  if (u.isCampusExpert) badges.push("campus-expert");
  if (u.isBountyHunter) badges.push("bounty-hunter");
  if (u.isDeveloperProgramMember) badges.push("developer-program");
  if (u.hasSponsorsListing) badges.push("sponsors");

  return {
    followers: u.followers.totalCount,
    sponsors: u.sponsors.totalCount,
    stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
    topRepositories: repos.slice(0, 3).map((r) => ({ name: r.nameWithOwner, url: r.url, stars: r.stargazerCount })),
    starsThisYear: countStarsInYear(recent, year),
    badges,
  };
}

/** Stars dated in `year`; `atLeast` when a full page was all this year, so there are more we didn't read. */
function countStarsInYear(recent: RecentStarsResult | null, year: number): RawRecognition["starsThisYear"] {
  const nodes = recent?.user?.repositories.nodes;
  if (!nodes || nodes.some((n) => n === null)) return null;
  const prefix = String(year);
  let count = 0;
  let atLeast = false;
  for (const node of nodes) {
    const inYear = present(node!.stargazers.edges).filter((e) => e.starredAt?.startsWith(prefix)).length;
    count += inYear;
    if (inYear === STAR_PAGE) atLeast = true;
  }
  return { count, atLeast };
}

// -------------------------------------------------------------- activity

interface UserSummary {
  user: {
    id: string;
    login: string;
    name: string | null;
    avatarUrl: string;
    contributionsCollection: ContributionTotals & {
      commitContributionsByRepository: {
        repository: {
          name: string;
          owner: { login: string };
          nameWithOwner: string;
          url: string;
          isPrivate: boolean;
          primaryLanguage: { name: string; color: string | null } | null;
        };
        contributions: { totalCount: number };
      }[];
    };
  } | null;
}

/**
 * Everything one wrap needs: totals and calendar, then commit timestamps from
 * the person's busiest repositories, their pull requests and their reviews.
 * Scoped to one organization when `org` is given.
 */
export async function fetchActivity(
  token: string,
  login: string,
  year: number,
  org: { id: string; login: string } | null,
  branchNames: BranchNames = DEFAULT_BRANCH_NAMES,
): Promise<RawActivity | null> {
  const range = yearRange(year);
  const scope = { login, orgId: org?.id ?? null, from: range.from, to: range.to };

  const summary = await graphql<UserSummary>(token, Q.USER_SUMMARY, scope);
  if (!summary.user) return null;
  const { contributionsCollection: c, ...user } = summary.user;

  const sources = c.commitContributionsByRepository
    .filter((r) => r.repository)
    .sort((a, b) => b.contributions.totalCount - a.contributions.totalCount);
  const repositories: RawRepositoryContribution[] = sources.map((r) => ({
    name: r.repository.nameWithOwner,
    url: r.repository.url,
    isPrivate: r.repository.isPrivate,
    language: r.repository.primaryLanguage,
    commits: r.contributions.totalCount,
  }));
  const commitSources = sources
    .slice(0, MAX_REPOS_FOR_COMMITS)
    .map((r) => ({ owner: r.repository.owner.login, repo: r.repository.name, name: r.repository.nameWithOwner }));

  const missing: string[] = [];
  const emptyDetails: Awaited<ReturnType<typeof fetchRepositoryDetails>> = {
    byRepo: new Map(),
    commits: [],
    unmerged: [],
    truncated: false,
  };
  const [repoDetails, pullRequests, reviewResult, recognition] = await Promise.all([
    optional("commit details", missing, emptyDetails, () =>
      fetchRepositoryDetails(token, { id: user.id, login: user.login }, commitSources, range, branchNames),
    ),
    optional("pull requests", missing, { items: [], truncated: false }, () => fetchPullRequests(token, login, org?.login ?? null, range)),
    optional("reviews", missing, { items: [], truncated: false }, () => fetchReviews(token, scope)),
    // A celebration, not a requirement: a failed lookup must not cost anyone their wrap.
    fetchRecognition(token, login, year).catch(() => undefined),
  ]);

  for (const repo of repositories) {
    const details = repoDetails.byRepo.get(repo.name);
    if (details) repo.branches = details;
  }

  return {
    user: { login: user.login, name: user.name, avatarUrl: user.avatarUrl },
    year,
    organization: org?.login ?? null,
    totals: {
      commits: c.totalCommitContributions,
      pullRequests: c.totalPullRequestContributions,
      reviews: c.totalPullRequestReviewContributions,
      issues: c.totalIssueContributions,
      restricted: c.restrictedContributionsCount,
    },
    calendar: flattenCalendar(c.contributionCalendar),
    repositories,
    commits: repoDetails.commits,
    unmergedBranches: repoDetails.unmerged,
    recognition,
    pullRequests: pullRequests.items,
    reviews: reviewResult.items,
    truncated: repoDetails.truncated || pullRequests.truncated || reviewResult.truncated || repositories.length > MAX_REPOS_FOR_COMMITS,
    missing,
  };
}

type RepoRef = { owner: string; repo: string; name: string };
type Range = { from: string; to: string };

/**
 * For each of the person's busiest repos: which branch is production and
 * which is development, how many of their commits each holds, and their
 * commit timestamps (read from the development branch, where work lands
 * first, so nothing is missed before it is released).
 */
async function fetchRepositoryDetails(
  token: string,
  author: { id: string; login: string },
  repos: RepoRef[],
  range: Range,
  names: BranchNames,
): Promise<{ commits: RawCommit[]; byRepo: Map<string, RepositoryBranches>; unmerged: RawUnmergedBranch[]; truncated: boolean }> {
  const byRepo = new Map<string, RepositoryBranches>();
  const unmerged: RawUnmergedBranch[] = [];
  let truncated = false;

  const perRepo = await mapLimit(repos, 3, async (ref) => {
    const details = await fetchBranches(token, ref, author, range, names).catch(() => null);
    const branches = details?.branches;
    if (details) {
      byRepo.set(ref.name, details.branches);
      unmerged.push(...details.unmerged);
    }
    const workBranch = branches?.development ?? branches?.production ?? null;
    if (!workBranch) return [];
    const result = await fetchCommitHistory(token, ref, workBranch, author.id, range);
    if (result.truncated) truncated = true;
    return result.commits;
  });
  return { commits: perRepo.flat(), byRepo, unmerged, truncated };
}

/** Branches checked for unmerged work per repository, most recently updated first. */
const MAX_BRANCH_CANDIDATES = 8;

interface BranchDetails {
  branches: RepositoryBranches;
  unmerged: RawUnmergedBranch[];
}

async function fetchBranches(
  token: string,
  ref: RepoRef,
  author: { id: string; login: string },
  range: Range,
  names: BranchNames,
): Promise<BranchDetails | null> {
  type Node = {
    name: string;
    target: { committedDate?: string; author?: { user: { login: string } | null } | null } | null;
    merged: { totalCount: number };
    open: { totalCount: number };
  };
  type Branches = { repository: { defaultBranchRef: { name: string } | null; refs: { nodes: Node[] } | null } | null };
  const data = await graphql<Branches>(token, Q.REPO_BRANCHES, { owner: ref.owner, name: ref.repo });
  const repo = data.repository;
  if (!repo) return null;
  const nodes = present(repo.refs?.nodes);
  const defaultBranch = repo.defaultBranchRef?.name ?? null;
  const { production, development } = resolveBranches(
    nodes.map((n) => n.name),
    defaultBranch,
    names,
  );
  if (!production) return null;
  const base = development ?? production;

  // Candidates: branches whose latest commit is this person's, from this year,
  // that aren't a main line and never had a merged pull request (which also
  // covers squash merges, where the original commits never reach the base).
  const me = author.login.toLowerCase();
  const candidates = nodes
    .filter(
      (n) =>
        n.name !== production &&
        n.name !== development &&
        n.merged.totalCount === 0 &&
        n.target?.author?.user?.login.toLowerCase() === me &&
        !!n.target.committedDate &&
        n.target.committedDate >= range.from &&
        n.target.committedDate <= range.to,
    )
    .slice(0, MAX_BRANCH_CANDIDATES);

  type Compare = { aheadBy: number; status: string } | null;
  type Count = { target: { history?: { totalCount: number } } } | null;
  type Counts = { repository: { production: Count; development: (Count & Record<string, Compare>) | null } | null };
  const variables: Record<string, string> = {
    owner: ref.owner,
    name: ref.repo,
    author: author.id,
    since: range.from,
    until: range.to,
    production: `refs/heads/${production}`,
    development: `refs/heads/${base}`,
  };
  candidates.forEach((c, i) => (variables[`b${i}`] = `refs/heads/${c.name}`));
  const counts = await graphql<Counts>(token, Q.repoBranchCounts(candidates.length), variables);
  const dev = counts.repository?.development ?? null;

  const unmerged = candidates.flatMap((c, i): RawUnmergedBranch[] => {
    const compare = (dev as Record<string, Compare> | null)?.[`c${i}`];
    if (!compare || compare.aheadBy === 0 || compare.status === "BEHIND" || compare.status === "IDENTICAL") return [];
    return [
      {
        repository: ref.name,
        name: c.name,
        lastCommitAt: c.target!.committedDate!,
        aheadBy: compare.aheadBy,
        hasOpenPullRequest: c.open.totalCount > 0,
      },
    ];
  });

  return {
    branches: {
      defaultBranch,
      production,
      development,
      productionCommits: counts.repository?.production?.target.history?.totalCount ?? 0,
      developmentCommits: development ? (dev?.target.history?.totalCount ?? 0) : null,
    },
    unmerged,
  };
}

async function fetchCommitHistory(
  token: string,
  ref: RepoRef,
  branch: string,
  authorId: string,
  range: Range,
): Promise<{ commits: RawCommit[]; truncated: boolean }> {
  type Node = { oid: string; authoredDate: string; messageHeadline: string; additions: number; deletions: number; url: string };
  type Data = { repository: { ref: { target: { history?: Connection<Node> } } | null } | null };

  const commits: RawCommit[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_COMMIT_PAGES_PER_REPO; page++) {
    const data: Data = await graphql<Data>(token, Q.REPO_COMMITS, {
      owner: ref.owner,
      name: ref.repo,
      branch: `refs/heads/${branch}`,
      author: authorId,
      since: range.from,
      until: range.to,
      after,
    }).catch(() => ({ repository: null }));
    const history = data.repository?.ref?.target.history;
    if (!history) break;
    for (const n of present(history.nodes)) {
      commits.push({
        oid: n.oid,
        authoredDate: n.authoredDate,
        message: n.messageHeadline,
        additions: n.additions,
        deletions: n.deletions,
        repository: ref.name,
        url: n.url,
      });
    }
    if (!history.pageInfo.hasNextPage) return { commits, truncated: false };
    after = history.pageInfo.endCursor;
  }
  return { commits, truncated: after !== null };
}

async function fetchPullRequests(
  token: string,
  login: string,
  org: string | null,
  range: { fromDate: string; toDate: string },
): Promise<{ items: RawPullRequest[]; truncated: boolean }> {
  type Node = Omit<RawPullRequest, "repository"> & { repository: { nameWithOwner: string } };
  const q = `is:pr author:${login} created:${range.fromDate}..${range.toDate}${org ? ` org:${org}` : ""}`;
  const items: RawPullRequest[] = [];
  let after: string | null = null;
  // Each pull request asks for its line counts, which GitHub computes on the fly: a full page of
  // big PRs can time out (502). Then the same page is asked for in smaller pieces.
  let first = 100;
  for (let page = 0; page < MAX_PR_PAGES * 4; page++) {
    let data: { search: Connection<Partial<Node>> };
    try {
      data = await graphql(token, Q.PULL_REQUEST_SEARCH, { q, after, first });
    } catch (error) {
      if (!isGatewayFailure(error) || first <= 25) throw error;
      first = Math.max(25, first / 2);
      continue;
    }
    // Non-PR search hits come back as empty objects.
    for (const n of present(data.search.nodes)) {
      if (isPullRequest(n)) items.push({ ...n, repository: n.repository.nameWithOwner });
    }
    if (!data.search.pageInfo.hasNextPage) return { items, truncated: false };
    after = data.search.pageInfo.endCursor;
  }
  return { items, truncated: true };
}

async function fetchReviews(
  token: string,
  scope: { login: string; orgId: string | null; from: string; to: string },
): Promise<{ items: RawReview[]; truncated: boolean }> {
  type Node = {
    pullRequestReview: { state: ReviewState; submittedAt: string | null } | null;
    pullRequest: { author: { login: string } | null; repository: { nameWithOwner: string } } | null;
  };
  type Data = { user: { contributionsCollection: { pullRequestReviewContributions: Connection<Node> } } | null };
  const items: RawReview[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_REVIEW_PAGES; page++) {
    const data: Data = await graphql<Data>(token, Q.USER_REVIEWS, { ...scope, after });
    const connection = data.user?.contributionsCollection.pullRequestReviewContributions;
    if (!connection) break;
    for (const n of present(connection.nodes)) {
      if (!n.pullRequestReview || !n.pullRequest) continue;
      items.push({
        state: n.pullRequestReview.state,
        submittedAt: n.pullRequestReview.submittedAt ?? "",
        pullRequestAuthor: n.pullRequest.author?.login ?? null,
        repository: n.pullRequest.repository.nameWithOwner,
      });
    }
    if (!connection.pageInfo.hasNextPage) return { items, truncated: false };
    after = connection.pageInfo.endCursor;
  }
  return { items, truncated: true };
}

function isPullRequest<T extends { number: number }>(node: Partial<T>): node is T {
  return typeof node.number === "number";
}

function flattenCalendar(calendar: ContributionTotals["contributionCalendar"]): CalendarDay[] {
  return calendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })));
}

// ---------------------------------------------------------------- projects

const MAX_PROJECT_COMMIT_PAGES = 30; // 3,000 commits per repository per year
const MAX_PROJECT_PR_PAGES = 20; // 1,000 pull requests: GitHub search stops there anyway
const REPO_HEADS_BATCH = 10;
/** GitHub rejects search queries longer than this; repo qualifiers are split across searches. */
const MAX_SEARCH_QUERY = 250;

/** Repositories in the organization pushed to during `year` (or later), archived ones included. */
export async function fetchOrgRepositories(token: string, orgLogin: string, year: number): Promise<OrgRepository[]> {
  type Node = Omit<OrgRepository, "language"> & { primaryLanguage: OrgRepository["language"] };
  type Data = { organization: { repositories: Connection<Node> } | null };
  const since = `${year}-01-01`;
  const repos: OrgRepository[] = [];
  let after: string | null = null;
  for (let page = 0; page < 10; page++) {
    const data: Data = await graphql<Data>(token, Q.ORG_REPOSITORIES, { org: orgLogin, after });
    const conn = data.organization?.repositories;
    if (!conn) break;
    for (const { primaryLanguage, ...r } of present(conn.nodes)) {
      // Ordered by last push: once one is older than the year, the rest are too.
      if (r.pushedAt < since) return repos;
      repos.push({ ...r, language: primaryLanguage });
    }
    if (!conn.pageInfo.hasNextPage) break;
    after = conn.pageInfo.endCursor;
  }
  return repos;
}

/** Splits `repo:org/a repo:org/b ...` into searches that fit GitHub's query length limit. */
export function repoQualifierChunks(orgLogin: string, repos: string[], base: string): string[] {
  const chunks: string[] = [];
  let current: string[] = [];
  for (const repo of repos) {
    const next = [...current, `repo:${orgLogin}/${repo}`];
    if (current.length > 0 && `${base} ${next.join(" ")}`.length > MAX_SEARCH_QUERY) {
      chunks.push(`${base} ${current.join(" ")}`);
      current = [`repo:${orgLogin}/${repo}`];
    } else current = next;
  }
  if (current.length > 0) chunks.push(`${base} ${current.join(" ")}`);
  return chunks;
}

/** One project's year: every commit on each repo's working branch, plus merged and open pull requests. */
export async function fetchProjectActivity(
  token: string,
  orgLogin: string,
  project: ProjectGroup,
  year: number,
  branchNames: BranchNames = DEFAULT_BRANCH_NAMES,
): Promise<ProjectActivity> {
  const range = yearRange(year);

  // Which branch to read in each repo: development when it has one, where work lands first.
  type Head = {
    name: string;
    url: string;
    primaryLanguage: ProjectRepo["language"];
    defaultBranchRef: { name: string } | null;
    refs: { nodes: { name: string }[] };
  } | null;
  const batches: string[][] = [];
  for (let i = 0; i < project.repos.length; i += REPO_HEADS_BATCH) batches.push(project.repos.slice(i, i + REPO_HEADS_BATCH));
  const heads = (
    await mapLimit(batches, 2, async (batch) => {
      const variables: Record<string, string> = { owner: orgLogin };
      batch.forEach((name, i) => (variables[`n${i}`] = name));
      const data = await graphql<Record<string, Head>>(token, Q.repoHeads(batch.length), variables);
      return batch.map((_, i) => data[`r${i}`]);
    })
  ).flat();

  const repos: ProjectRepo[] = heads
    .filter((h): h is NonNullable<Head> => h !== null)
    .map((h) => {
      const resolved = resolveBranches(
        present(h.refs.nodes).map((r) => r.name),
        h.defaultBranchRef?.name ?? null,
        branchNames,
      );
      return { name: h.name, url: h.url, branch: resolved.development ?? resolved.production, language: h.primaryLanguage };
    });

  const histories = await mapLimit(repos, 3, (repo) => fetchProjectHistory(token, orgLogin, repo, range));
  const repoNames = repos.map((r) => r.name);
  const missing: string[] = [];
  const none = { items: [], truncated: false };
  const [merged, open] = await Promise.all([
    optional("merged pull requests", missing, none, () =>
      searchProjectPullRequests(
        token,
        repoQualifierChunks(orgLogin, repoNames, `is:pr is:merged merged:${range.fromDate}..${range.toDate}`),
      ),
    ),
    optional("open pull requests", missing, none, () =>
      searchProjectPullRequests(token, repoQualifierChunks(orgLogin, repoNames, "is:pr is:open")),
    ),
  ]);

  return {
    org: orgLogin,
    year,
    project,
    repos,
    commits: histories.flatMap((h) => h.commits),
    mergedPullRequests: merged.items,
    openPullRequests: open.items,
    truncated: histories.some((h) => h.truncated) || merged.truncated || open.truncated,
    missing,
  };
}

async function fetchProjectHistory(
  token: string,
  orgLogin: string,
  repo: ProjectRepo,
  range: Range,
): Promise<{ commits: ProjectCommit[]; truncated: boolean }> {
  type Node = {
    oid: string;
    authoredDate: string;
    messageHeadline: string;
    additions: number;
    deletions: number;
    url: string;
    author: { name: string | null; user: { login: string; name: string | null; avatarUrl: string } | null } | null;
  };
  type Data = { repository: { ref: { target: { history?: Connection<Node> } } | null } | null };
  if (!repo.branch) return { commits: [], truncated: false };

  const commits: ProjectCommit[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_PROJECT_COMMIT_PAGES; page++) {
    const data: Data = await graphql<Data>(token, Q.PROJECT_HISTORY, {
      owner: orgLogin,
      name: repo.name,
      branch: `refs/heads/${repo.branch}`,
      since: range.from,
      until: range.to,
      after,
    }).catch(() => ({ repository: null }));
    const history = data.repository?.ref?.target.history;
    if (!history) break;
    for (const n of present(history.nodes)) {
      const user = n.author?.user ?? null;
      commits.push({
        oid: n.oid,
        authoredDate: n.authoredDate,
        message: n.messageHeadline,
        additions: n.additions,
        deletions: n.deletions,
        repository: repo.name,
        url: n.url,
        author: { login: user?.login ?? null, name: user?.name ?? n.author?.name ?? "Unknown", avatarUrl: user?.avatarUrl ?? null },
      });
    }
    if (!history.pageInfo.hasNextPage) return { commits, truncated: false };
    after = history.pageInfo.endCursor;
  }
  return { commits, truncated: after !== null };
}

async function searchProjectPullRequests(token: string, queries: string[]): Promise<{ items: ProjectPullRequest[]; truncated: boolean }> {
  type Node = {
    number?: number;
    title: string;
    url: string;
    repository: { name: string };
    createdAt: string;
    mergedAt: string | null;
    closedAt: string | null;
    additions: number;
    deletions: number;
    baseRefName: string;
    author: { login: string; avatarUrl: string; name?: string | null } | null;
    reviews: { nodes: ({ state: ReviewState; submittedAt: string | null; author: { login: string } | null } | null)[] };
  };
  type Data = { search: Connection<Node | Record<string, never>> };

  const items: ProjectPullRequest[] = [];
  let truncated = false;
  for (const query of queries) {
    let after: string | null = null;
    for (let page = 0; ; page++) {
      if (page === MAX_PROJECT_PR_PAGES) {
        truncated = true;
        break;
      }
      const data: Data = await graphql<Data>(token, Q.PROJECT_PULL_REQUESTS, { query, after });
      for (const n of present(data.search.nodes)) {
        if (!("number" in n) || typeof n.number !== "number") continue;
        items.push({
          number: n.number,
          title: n.title,
          url: n.url,
          repository: n.repository.name,
          createdAt: n.createdAt,
          mergedAt: n.mergedAt,
          closedAt: n.closedAt,
          additions: n.additions,
          deletions: n.deletions,
          baseRefName: n.baseRefName,
          author: n.author ? { login: n.author.login, name: n.author.name ?? n.author.login, avatarUrl: n.author.avatarUrl } : null,
          reviews: n.reviews.nodes
            .filter((r): r is NonNullable<typeof r> => r !== null && r.submittedAt !== null)
            .map((r) => ({ author: r.author?.login ?? null, state: r.state, submittedAt: r.submittedAt! })),
        });
      }
      if (!data.search.pageInfo.hasNextPage) break;
      after = data.search.pageInfo.endCursor;
    }
  }
  return { items, truncated };
}

// ---------------------------------------------------------------- team invite

export interface PublicOrg {
  login: string;
  avatarUrl: string;
}

/**
 * Organizations someone shows publicly on their profile. Needs no scope, so it works
 * after a personal sign-in, when GitHub won't list private memberships.
 */
export async function fetchPublicOrgs(token: string, login: string): Promise<PublicOrg[]> {
  const response = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}/orgs?per_page=20`, {
    headers: { Authorization: `bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "org-wrapped" },
    cache: "no-store",
  });
  if (!response.ok) return [];
  const orgs = (await response.json()) as { login: string; avatar_url: string }[];
  return orgs.map((o) => ({ login: o.login, avatarUrl: o.avatar_url }));
}

/**
 * Organizations that installed this GitHub App and that the signed-in person can see.
 * With a GitHub App this is the honest list: an organization the app isn't installed
 * in can't be read at all.
 */
export async function fetchAppInstallations(token: string): Promise<ViewerOrg[]> {
  const response = await fetch("https://api.github.com/user/installations?per_page=100", {
    headers: { Authorization: `bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "org-wrapped" },
    cache: "no-store",
  });
  if (response.status === 401) throw new GitHubError("unauthorized", "Your GitHub session expired. Sign in again.");
  if (!response.ok) throw new GitHubError("unknown", `GitHub returned ${response.status}.`);
  const body = (await response.json()) as { installations: { account: { login: string; avatar_url: string; type: string } | null }[] };
  return body.installations
    .filter((i) => i.account?.type === "Organization")
    .map((i) => ({ login: i.account!.login, name: null, avatarUrl: i.account!.avatar_url, viewerCanAdminister: false }));
}
