import { daysBetween, isAfterHours, isWeekend, parseLocalMoment } from "./time";
import {
  DEFAULT_SCHEDULE,
  type CalendarDay,
  type RawActivity,
  type RawCommit,
  type RawPullRequest,
  type RawReview,
  type ReviewState,
  type WorkSchedule,
} from "./types";

/**
 * Projects: a product is often several repositories (an API, a portal, a few
 * microservices). A project groups them so the team can see the product's year,
 * not one repo at a time. Projects are found from repository names, and anyone
 * can also pick their own set of repositories.
 */

export interface OrgRepository {
  name: string;
  url: string;
  description: string | null;
  pushedAt: string;
  isArchived: boolean;
  language: { name: string; color: string | null } | null;
}

export interface ProjectGroup {
  /** URL-safe id; "custom" for a hand-picked set. */
  slug: string;
  name: string;
  /** Repository names (without the owner), sorted. */
  repos: string[];
}

export const CUSTOM_PROJECT = "custom";
export const MAX_PROJECT_REPOS = 20;

/** Words that describe a repository's role, not the product it belongs to. */
const ROLE_WORDS = new Set([
  "api",
  "app",
  "apps",
  "backend",
  "be",
  "client",
  "core",
  "docs",
  "frontend",
  "fe",
  "gateway",
  "infra",
  "infrastructure",
  "ios",
  "android",
  "lib",
  "libs",
  "mobile",
  "module",
  "portal",
  "server",
  "service",
  "services",
  "sdk",
  "ui",
  "web",
  "website",
  "worker",
  "admin",
  "dashboard",
  "deploy",
  "deployment",
  "config",
  "common",
  "shared",
  "cli",
  "bot",
  "svc",
  "ms",
]);

const tokens = (name: string) => name.split(/[-_.\s]+/).filter(Boolean);

/** The product part of a repository name: "land-tenure-backend" -> "land-tenure". */
export function projectStem(name: string): string {
  const parts = tokens(name.toLowerCase());
  while (parts.length > 1 && ROLE_WORDS.has(parts[parts.length - 1])) parts.pop();
  return parts.join("-");
}

const titleCase = (stem: string) =>
  stem
    .split("-")
    .map((p) => (p.length <= 3 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1)))
    .join(" ");

/**
 * Repositories whose names share a product stem become a project:
 * smartserve-backend + smartserve-mobile -> "Smartserve". Single repositories
 * are not projects; the repository picker covers combinations names can't see.
 */
export function groupRepositories(repos: Pick<OrgRepository, "name">[]): ProjectGroup[] {
  const byStem = new Map<string, string[]>();
  for (const { name } of repos) {
    const stem = projectStem(name);
    if (!stem) continue;
    byStem.set(stem, [...(byStem.get(stem) ?? []), name]);
  }
  return [...byStem.entries()]
    .filter(([, names]) => names.length >= 2)
    .map(([stem, names]) => ({ slug: stem, name: titleCase(stem), repos: names.toSorted((a, b) => a.localeCompare(b)) }))
    .toSorted((a, b) => b.repos.length - a.repos.length || a.name.localeCompare(b.name));
}

const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/;

/** Reads a hand-picked "a,b,c" list, keeping only repositories that exist in the organization. */
export function parseRepoList(value: string | undefined, known: Pick<OrgRepository, "name">[]): string[] {
  if (!value) return [];
  const byLower = new Map(known.map((r) => [r.name.toLowerCase(), r.name]));
  const picked = value
    .split(",")
    .map((v) => v.trim())
    .filter((v) => REPO_NAME.test(v))
    .map((v) => byLower.get(v.toLowerCase()))
    .filter((v): v is string => Boolean(v));
  return [...new Set(picked)].toSorted((a, b) => a.localeCompare(b)).slice(0, MAX_PROJECT_REPOS);
}

/** The project a page asks for: a detected one by slug, or "custom" with its repositories. */
export function resolveProject(slug: string, reposParam: string | undefined, known: OrgRepository[]): ProjectGroup | null {
  if (slug === CUSTOM_PROJECT) {
    const repos = parseRepoList(reposParam, known);
    if (repos.length === 0) return null;
    const stems = new Set(repos.map(projectStem));
    const name = stems.size === 1 ? titleCase([...stems][0]) : repos.length <= 3 ? repos.join(" + ") : `${repos.length} repositories`;
    return { slug: CUSTOM_PROJECT, name, repos };
  }
  return groupRepositories(known).find((g) => g.slug === slug) ?? null;
}

/** Query string that reopens a project on another page. */
export function projectQuery(project: ProjectGroup): string {
  const params = new URLSearchParams({ project: project.slug });
  if (project.slug === CUSTOM_PROJECT) params.set("repos", project.repos.join(","));
  return params.toString();
}

/** Link to a project page (`sub` = "/wrap" for its story), keeping a hand-picked set's repositories. */
export function projectPath(org: string, project: ProjectGroup, year: number, sub = ""): string {
  const params = new URLSearchParams();
  if (project.slug === CUSTOM_PROJECT) params.set("repos", project.repos.join(","));
  params.set("year", String(year));
  return `/org/${encodeURIComponent(org)}/projects/${encodeURIComponent(project.slug)}${sub}?${params}`;
}

// ------------------------------------------------------------- activity data

export interface ProjectAuthor {
  /** GitHub login; null when the commit's email isn't linked to an account. */
  login: string | null;
  name: string;
  avatarUrl: string | null;
}

export interface ProjectCommit extends RawCommit {
  author: ProjectAuthor;
}

export interface ProjectReview {
  author: string | null;
  state: ReviewState;
  submittedAt: string;
}

export interface ProjectPullRequest extends RawPullRequest {
  author: ProjectAuthor | null;
  reviews: ProjectReview[];
}

export interface ProjectRepo {
  name: string;
  url: string;
  /** The branch whose history was read: development when the repo has one, else production. */
  branch: string | null;
  language: { name: string; color: string | null } | null;
}

/** One project's year, as read from GitHub. */
export interface ProjectActivity {
  org: string;
  year: number;
  project: ProjectGroup;
  repos: ProjectRepo[];
  commits: ProjectCommit[];
  /** Pull requests merged during the year. */
  mergedPullRequests: ProjectPullRequest[];
  /** Pull requests open right now. */
  openPullRequests: ProjectPullRequest[];
  /** True when a page cap was hit, so the history is a sample. */
  truncated: boolean;
  /** Parts GitHub couldn't return this time (e.g. "pull requests"). */
  missing?: string[];
}

const isBot = (login: string | null | undefined) =>
  !!login && (/\[bot\]$/i.test(login) || /^(dependabot|renovate|github-actions)/i.test(login));
const key = (a: ProjectAuthor) => (a.login ? a.login.toLowerCase() : `~${a.name.toLowerCase()}`);

// ------------------------------------------------------------- dashboard

export interface ProjectMemberStats {
  /** Set on rows shown without team access (see privacy.ts). */
  anonymous?: boolean;
  isViewer?: boolean;
  login: string;
  name: string | null;
  avatarUrl: string;
  commits: number;
  mergedPullRequests: number;
  reviewedForOthers: number;
  openPullRequests: number;
  abandonedPullRequests: number;
  activeDays: number;
  longestStreak: number;
  months: number[];
  additions: number;
  deletions: number;
}

export interface ProjectRepoStats {
  name: string;
  url: string;
  branch: string | null;
  language: { name: string; color: string | null } | null;
  commits: number;
  contributors: number;
}

export interface ProjectStats {
  members: ProjectMemberStats[];
  repos: ProjectRepoStats[];
  totals: {
    commits: number;
    contributors: number;
    mergedPullRequests: number;
    openPullRequests: number;
    reviews: number;
    additions: number;
    deletions: number;
  };
  /** Commits by people without a linked GitHub account: counted in totals, not ranked. */
  unlinkedCommits: number;
  months: number[];
  weekdays: number[];
  hours: number[];
  peakHour: number | null;
  peakWeekday: number | null;
  afterHoursShare: number;
  weekendShare: number;
  busiestDay: CalendarDay | null;
  medianHoursToMerge: number | null;
  biggestPullRequest: ProjectPullRequest | null;
}

function streakOf(dates: string[]): number {
  const sorted = [...new Set(dates)].toSorted();
  let best = 0;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && daysBetween(sorted[i - 1], sorted[i]) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

const indexOfMax = (values: number[]) => {
  const max = Math.max(...values);
  return max > 0 ? values.indexOf(max) : null;
};

const median = (values: number[]) => {
  if (values.length === 0) return null;
  const s = values.toSorted((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/** Everything the project dashboard and the project's own wrap show. */
export function computeProjectStats(activity: ProjectActivity, schedule: WorkSchedule = DEFAULT_SCHEDULE): ProjectStats {
  const commits = activity.commits.filter((c) => !isBot(c.author.login));
  const people = new Map<string, ProjectMemberStats & { dates: string[] }>();
  const person = (a: ProjectAuthor) => {
    const k = key(a);
    let p = people.get(k);
    if (!p) {
      p = {
        login: a.login ?? "",
        name: a.name || null,
        avatarUrl: a.avatarUrl ?? "",
        commits: 0,
        mergedPullRequests: 0,
        reviewedForOthers: 0,
        openPullRequests: 0,
        abandonedPullRequests: 0,
        activeDays: 0,
        longestStreak: 0,
        months: new Array<number>(12).fill(0),
        additions: 0,
        deletions: 0,
        dates: [],
      };
      people.set(k, p);
    }
    return p;
  };

  const months = new Array<number>(12).fill(0);
  const weekdays = new Array<number>(7).fill(0);
  const hours = new Array<number>(24).fill(0);
  const perDay = new Map<string, number>();
  const perRepo = new Map<string, { commits: number; authors: Set<string> }>();
  let afterHours = 0;
  let weekend = 0;
  let timed = 0;

  for (const c of commits) {
    const p = person(c.author);
    p.commits++;
    p.additions += c.additions;
    p.deletions += c.deletions;
    const repo = perRepo.get(c.repository) ?? { commits: 0, authors: new Set<string>() };
    repo.commits++;
    repo.authors.add(key(c.author));
    perRepo.set(c.repository, repo);

    const m = parseLocalMoment(c.authoredDate);
    if (!m) continue;
    timed++;
    p.dates.push(m.date);
    p.months[Number(m.date.slice(5, 7)) - 1]++;
    months[Number(m.date.slice(5, 7)) - 1]++;
    weekdays[m.weekday - 1]++;
    hours[m.hour]++;
    perDay.set(m.date, (perDay.get(m.date) ?? 0) + 1);
    if (isAfterHours(m, schedule)) afterHours++;
    if (isWeekend(m, schedule)) weekend++;
  }

  const merged = activity.mergedPullRequests.filter((pr) => !isBot(pr.author?.login));
  for (const pr of merged) {
    if (pr.author) person(pr.author).mergedPullRequests++;
    // One review credit per reviewer per pull request, never for reviewing your own.
    const reviewers = new Set(
      pr.reviews
        .filter((r) => r.author && r.state !== "PENDING" && r.author.toLowerCase() !== pr.author?.login?.toLowerCase())
        .map((r) => r.author!.toLowerCase()),
    );
    for (const reviewer of reviewers) {
      if (isBot(reviewer)) continue;
      const existing = [...people.values()].find((p) => p.login.toLowerCase() === reviewer);
      (existing ?? person({ login: reviewer, name: reviewer, avatarUrl: null })).reviewedForOthers++;
    }
  }
  for (const pr of activity.openPullRequests) {
    if (pr.author && !isBot(pr.author.login)) person(pr.author).openPullRequests++;
  }

  const all = [...people.values()].map(({ dates, ...p }) => ({ ...p, activeDays: new Set(dates).size, longestStreak: streakOf(dates) }));
  const members = all.filter((p) => p.login).toSorted((a, b) => b.commits - a.commits || a.login.localeCompare(b.login));
  const unlinkedCommits = all.filter((p) => !p.login).reduce((s, p) => s + p.commits, 0);

  const repoStats = activity.repos
    .map((r) => ({ ...r, commits: perRepo.get(r.name)?.commits ?? 0, contributors: perRepo.get(r.name)?.authors.size ?? 0 }))
    .toSorted((a, b) => b.commits - a.commits || a.name.localeCompare(b.name));

  const busiest = [...perDay.entries()].reduce<CalendarDay | null>(
    (best, [date, count]) => (!best || count > best.count ? { date, count } : best),
    null,
  );
  const mergeHours = merged
    .map((pr) => (Date.parse(pr.mergedAt!) - Date.parse(pr.createdAt)) / 3_600_000)
    .filter((h) => Number.isFinite(h) && h >= 0);
  const biggest = merged.reduce<ProjectPullRequest | null>(
    (b, pr) => (!b || pr.additions + pr.deletions > b.additions + b.deletions ? pr : b),
    null,
  );

  return {
    members,
    repos: repoStats,
    totals: {
      commits: commits.length,
      contributors: all.filter((p) => p.commits > 0).length,
      mergedPullRequests: merged.length,
      openPullRequests: activity.openPullRequests.length,
      reviews: members.reduce((s, m) => s + m.reviewedForOthers, 0),
      additions: commits.reduce((s, c) => s + c.additions, 0),
      deletions: commits.reduce((s, c) => s + c.deletions, 0),
    },
    unlinkedCommits,
    months,
    weekdays,
    hours,
    peakHour: indexOfMax(hours),
    peakWeekday: indexOfMax(weekdays),
    afterHoursShare: timed ? afterHours / timed : 0,
    weekendShare: timed ? weekend / timed : 0,
    busiestDay: busiest,
    medianHoursToMerge: median(mergeHours),
    biggestPullRequest: biggest,
  };
}

// ------------------------------------------------------------- one person's slice

/** Every day of the year up to `last`, so the year grid lines up with the calendar. */
function yearDays(year: number, counts: Map<string, number>, last: string): CalendarDay[] {
  const days: CalendarDay[] = [];
  for (let t = Date.UTC(year, 0, 1); ; t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (date > last || !date.startsWith(String(year))) break;
    days.push({ date, count: counts.get(date) ?? 0 });
  }
  return days;
}

/**
 * One person's part of a project, shaped like their normal activity so the
 * usual wrap (cards, nickname, badges) runs on it unchanged.
 */
export function personalProjectActivity(activity: ProjectActivity, login: string, today: string): RawActivity | null {
  const me = login.toLowerCase();
  const mine = activity.commits.filter((c) => c.author.login?.toLowerCase() === me);
  const authored = [...activity.mergedPullRequests, ...activity.openPullRequests].filter((pr) => pr.author?.login?.toLowerCase() === me);
  const reviews: RawReview[] = activity.mergedPullRequests.flatMap((pr) =>
    pr.reviews
      .filter((r) => r.author?.toLowerCase() === me && r.state !== "PENDING" && pr.author?.login?.toLowerCase() !== me)
      .map((r) => ({ state: r.state, submittedAt: r.submittedAt, pullRequestAuthor: pr.author?.login ?? null, repository: pr.repository })),
  );
  if (mine.length === 0 && authored.length === 0 && reviews.length === 0) return null;

  const profile = mine[0]?.author ?? authored[0]?.author ?? { login, name: login, avatarUrl: null };
  const perDay = new Map<string, number>();
  for (const c of mine) {
    const m = parseLocalMoment(c.authoredDate);
    if (m) perDay.set(m.date, (perDay.get(m.date) ?? 0) + 1);
  }
  const last = today.startsWith(String(activity.year)) ? today : `${activity.year}-12-31`;
  const perRepo = new Map<string, number>();
  for (const c of mine) perRepo.set(c.repository, (perRepo.get(c.repository) ?? 0) + 1);

  return {
    user: {
      login: profile.login ?? login,
      name: profile.name && profile.name !== profile.login ? profile.name : null,
      avatarUrl: profile.avatarUrl ?? `https://github.com/${encodeURIComponent(login)}.png`,
    },
    year: activity.year,
    organization: activity.org,
    project: activity.project.name,
    totals: { commits: mine.length, pullRequests: authored.length, reviews: reviews.length, issues: 0, restricted: 0 },
    calendar: yearDays(activity.year, perDay, last),
    repositories: activity.repos
      .filter((r) => perRepo.has(r.name))
      .map((r) => ({ name: `${activity.org}/${r.name}`, url: r.url, isPrivate: true, language: r.language, commits: perRepo.get(r.name)! }))
      .toSorted((a, b) => b.commits - a.commits),
    commits: mine.map((c) => ({
      oid: c.oid,
      authoredDate: c.authoredDate,
      message: c.message,
      additions: c.additions,
      deletions: c.deletions,
      repository: c.repository,
      url: c.url,
    })),
    pullRequests: authored.map((pr) => ({
      number: pr.number,
      title: pr.title,
      url: pr.url,
      repository: pr.repository,
      createdAt: pr.createdAt,
      mergedAt: pr.mergedAt,
      closedAt: pr.closedAt,
      additions: pr.additions,
      deletions: pr.deletions,
      baseRefName: pr.baseRefName,
    })),
    reviews,
    unmergedBranches: [],
    truncated: activity.truncated,
  };
}

/** Plain-text summary for the project wrap's copy button. */
export function projectShareText(project: ProjectGroup, year: number, stats: ProjectStats): string {
  const top = stats.members.find((m) => !m.anonymous && m === stats.members[0]);
  return [
    `${project.name} in ${year}: ${stats.totals.commits.toLocaleString("en")} commits`,
    `${stats.totals.mergedPullRequests.toLocaleString("en")} PRs merged`,
    `${stats.totals.contributors} contributors across ${stats.repos.length} repos`,
    top ? `top committer @${top.login}` : null,
  ]
    .filter(Boolean)
    .join(", ")
    .concat(".");
}
