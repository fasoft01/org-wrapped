import { DEFAULT_BRANCH_NAMES, isProductionBranch, type BranchNames } from "./branches";
import { classifyCommit } from "./commits";
import { providerWords } from "../provider";
import { awardNicknames } from "./nicknames";
import {
  daysBetween,
  formatClock,
  isAfterHours,
  isEarlyMorning,
  isLateNight,
  isWeekend,
  lateness,
  parseLocalMoment,
  type LocalMoment,
} from "./time";
import {
  DEFAULT_SCHEDULE,
  type CalendarDay,
  type CommitKind,
  type Nickname,
  type Project,
  type RawActivity,
  type RawCommit,
  type RawPullRequest,
  type WorkSchedule,
  type Wrap,
} from "./types";

/**
 * Turns raw GitHub activity into a wrap. Pure and deterministic: no network,
 * no clock (pass `today` for the current-streak calculation), so every number
 * on screen can be reproduced in a unit test.
 */
export function computeWrap(raw: RawActivity, options: { schedule?: WorkSchedule; today?: string; branches?: BranchNames } = {}): Wrap {
  const schedule = options.schedule ?? DEFAULT_SCHEDULE;
  const projects = projectStats(raw, options.branches ?? DEFAULT_BRANCH_NAMES);

  const time = timeOfDay(raw.commits, schedule);
  const calendar = calendarStats(raw.calendar, options.today);
  const pullRequests = pullRequestStats(raw.pullRequests);
  const reviews = reviewStats(raw);
  const commitKinds = countKinds(raw.commits);

  const additions = raw.commits.reduce((sum, c) => sum + c.additions, 0);
  const deletions = raw.commits.reduce((sum, c) => sum + c.deletions, 0);

  const totals: Wrap["totals"] = {
    commits: Math.max(raw.totals.commits, raw.commits.length),
    pullRequests: Math.max(raw.totals.pullRequests, pullRequests.opened),
    mergedPullRequests: pullRequests.merged,
    reviews: Math.max(raw.totals.reviews, reviews.given),
    issues: raw.totals.issues,
    contributions: raw.calendar.reduce((sum, d) => sum + d.count, 0),
    additions,
    deletions,
  };

  const stats: Omit<Wrap, "nickname" | "badges"> = {
    user: raw.user,
    year: raw.year,
    provider: raw.provider ?? "github",
    organization: raw.organization,
    project: raw.project ?? null,
    truncated: raw.truncated,
    missing: raw.missing ?? [],
    restricted: raw.totals.restricted,
    headline: headlineStat(totals, raw.totals.restricted),
    recognition: worthCelebrating(raw.recognition),
    totals,
    time,
    calendar,
    pullRequests,
    reviews,
    commitKinds,
    repositories: [...raw.repositories].sort((a, b) => b.commits - a.commits),
    languages: languageShares(raw),
    projects,
    shipping: shippingStats(projects),
    unmerged: unmergedStats(raw, options.today),
  };

  const { nickname, badges } = awardNicknames(stats);
  // Nicknames are written in GitHub's words; a GitLab year gets GitLab's.
  const local = (n: Nickname): Nickname => ({
    ...n,
    title: providerWords(n.title, stats.provider),
    blurb: providerWords(n.blurb, stats.provider),
  });
  return { ...stats, nickname: local(nickname), badges: badges.map(local) };
}

function timeOfDay(commits: RawCommit[], schedule: WorkSchedule): Wrap["time"] {
  const hours = new Array<number>(24).fill(0);
  const weekdays = new Array<number>(7).fill(0);
  let afterHours = 0;
  let lateNight = 0;
  let earlyMorning = 0;
  let weekend = 0;
  let fridayLate = 0;
  let latest: { moment: LocalMoment; commit: RawCommit } | null = null;
  let sampleSize = 0;

  for (const commit of commits) {
    const moment = parseLocalMoment(commit.authoredDate);
    if (!moment) continue;
    sampleSize++;
    hours[moment.hour]++;
    weekdays[moment.weekday - 1]++;
    if (isAfterHours(moment, schedule)) afterHours++;
    if (isLateNight(moment)) lateNight++;
    if (isEarlyMorning(moment)) earlyMorning++;
    if (isWeekend(moment, schedule)) weekend++;
    if (moment.weekday === 5 && moment.hour >= 16) fridayLate++;
    if (!latest || lateness(moment) > lateness(latest.moment)) latest = { moment, commit };
  }

  return {
    hours,
    weekdays,
    peakHour: indexOfMax(hours),
    peakWeekday: indexOfMax(weekdays),
    afterHours,
    afterHoursShare: sampleSize ? afterHours / sampleSize : 0,
    lateNight,
    earlyMorning,
    weekend,
    weekendShare: sampleSize ? weekend / sampleSize : 0,
    fridayLate,
    latestCommit: latest && {
      localTime: formatClock(latest.moment.hour, latest.moment.minute),
      weekday: latest.moment.weekday,
      message: latest.commit.message.split("\n", 1)[0] ?? "",
      url: latest.commit.url,
    },
    sampleSize,
  };
}

/**
 * Personal sign-ins can't read private repos, so for many people most of the
 * year is a bare count. Lead with the number that includes it rather than
 * show someone a fraction of their work.
 */
export function headlineStat(totals: Wrap["totals"], restricted: number): Wrap["headline"] {
  if (restricted > totals.commits && totals.contributions > totals.commits) {
    return { value: totals.contributions, label: "contributions", includesPrivate: true };
  }
  return { value: totals.commits, label: "commits", includesPrivate: false };
}

/** Only bring up stars and followers when there's something to cheer: a zero is not a moment. */
function worthCelebrating(r: RawActivity["recognition"]): Wrap["recognition"] {
  if (!r) return null;
  return r.stars > 0 || r.badges.length > 0 || r.sponsors > 0 || r.followers >= 10 ? r : null;
}

function calendarStats(days: CalendarDay[], today?: string): Wrap["calendar"] {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const active = sorted.filter((d) => d.count > 0);
  const months = new Array<number>(12).fill(0);
  for (const d of sorted) months[Number(d.date.slice(5, 7)) - 1] += d.count;

  let longest: Wrap["calendar"]["longestStreak"] = null;
  let runStart = "";
  let prev: string | null = null;
  for (const d of active) {
    if (!prev || daysBetween(prev, d.date) !== 1) runStart = d.date;
    const length = daysBetween(runStart, d.date) + 1;
    if (!longest || length > longest.days) longest = { days: length, start: runStart, end: d.date };
    prev = d.date;
  }

  let currentStreak = 0;
  if (today && active.length) {
    const last = active[active.length - 1].date;
    if (daysBetween(last, today) <= 1) {
      currentStreak = 1;
      for (let i = active.length - 1; i > 0 && daysBetween(active[i - 1].date, active[i].date) === 1; i--) currentStreak++;
    }
  }

  const busiestDay = active.reduce<CalendarDay | null>((best, d) => (!best || d.count > best.count ? d : best), null);

  // Calendar dates are plain days, so the weekday needs no timezone.
  const weekdays = new Array<number>(7).fill(0);
  for (const d of sorted) weekdays[(new Date(`${d.date}T00:00:00Z`).getUTCDay() + 6) % 7] += d.count;
  const contributions = weekdays.reduce((sum, n) => sum + n, 0);

  return {
    activeDays: active.length,
    longestStreak: longest,
    currentStreak,
    busiestDay,
    months,
    busiestMonth: indexOfMax(months),
    activeMonths: months.filter((m) => m > 0).length,
    weekdays,
    peakWeekday: indexOfMax(weekdays),
    weekendShare: contributions > 0 ? (weekdays[5] + weekdays[6]) / contributions : 0,
    days: sorted,
  };
}

function pullRequestStats(prs: RawPullRequest[]): Wrap["pullRequests"] {
  const merged = prs.filter((pr) => pr.mergedAt);
  const hoursToMerge = merged
    .map((pr) => ({ pr, hours: (Date.parse(pr.mergedAt!) - Date.parse(pr.createdAt)) / 3_600_000 }))
    .filter(({ hours }) => Number.isFinite(hours) && hours >= 0);
  const fastest = hoursToMerge.reduce<(typeof hoursToMerge)[number] | null>((best, x) => (!best || x.hours < best.hours ? x : best), null);
  const biggest = merged.reduce<RawPullRequest | null>(
    (best, pr) => (!best || pr.additions + pr.deletions > best.additions + best.deletions ? pr : best),
    null,
  );

  return {
    opened: prs.length,
    merged: merged.length,
    mergeRate: prs.length ? merged.length / prs.length : null,
    medianHoursToMerge: median(hoursToMerge.map((x) => x.hours)),
    biggest,
    fastestMerge: fastest,
  };
}

function reviewStats(raw: RawActivity): Wrap["reviews"] {
  const me = raw.user.login.toLowerCase();
  const submitted = raw.reviews.filter((r) => r.state !== "PENDING");
  const forOthers = submitted.filter((r) => r.pullRequestAuthor && r.pullRequestAuthor.toLowerCase() !== me);
  return {
    given: submitted.length,
    approvals: submitted.filter((r) => r.state === "APPROVED").length,
    changesRequested: submitted.filter((r) => r.state === "CHANGES_REQUESTED").length,
    comments: submitted.filter((r) => r.state === "COMMENTED").length,
    forOthers: forOthers.length,
    peopleHelped: new Set(forOthers.map((r) => r.pullRequestAuthor!.toLowerCase())).size,
  };
}

function projectStats(raw: RawActivity, names: BranchNames): Project[] {
  const merged = raw.pullRequests.filter((pr) => pr.mergedAt);
  return [...raw.repositories]
    .sort((a, b) => b.commits - a.commits)
    .map((repo) => {
      const prs = merged.filter((pr) => pr.repository === repo.name);
      return {
        name: repo.name,
        url: repo.url,
        isPrivate: repo.isPrivate,
        language: repo.language,
        commits: repo.commits,
        mergedPullRequests: prs.length,
        shippedPullRequests: prs.filter((pr) => isProductionBranch(pr.baseRefName, repo.branches?.production ?? null, names)).length,
        branches: repo.branches ?? null,
      };
    });
}

function shippingStats(projects: Project[]): Wrap["shipping"] {
  const known = projects.filter((p) => p.branches);
  if (!known.length) return null;
  const unique = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))];
  return {
    productionCommits: known.reduce((s, p) => s + p.branches!.productionCommits, 0),
    developmentCommits: known.reduce((s, p) => s + (p.branches!.developmentCommits ?? p.branches!.productionCommits), 0),
    shippedPullRequests: projects.reduce((s, p) => s + p.shippedPullRequests, 0),
    productionBranches: unique(known.map((p) => p.branches!.production)),
    developmentBranches: unique(known.map((p) => p.branches!.development)),
    liveProjects: known.filter((p) => p.branches!.productionCommits > 0).length,
  };
}

const STALE_AFTER_DAYS = 14;

function unmergedStats(raw: RawActivity, today?: string): Wrap["unmerged"] {
  const now = today ? Date.parse(`${today}T23:59:59Z`) : Date.parse(`${raw.year}-12-31T23:59:59Z`);
  const ageDays = (iso: string) => Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000));
  const open = raw.pullRequests.filter((pr) => !pr.mergedAt && !pr.closedAt);
  const oldest = open.reduce<RawPullRequest | null>((o, pr) => (!o || pr.createdAt < o.createdAt ? pr : o), null);
  const branches = [...(raw.unmergedBranches ?? [])].sort((a, b) => b.aheadBy - a.aheadBy);
  return {
    openPullRequests: open.length,
    stalePullRequests: open.filter((pr) => ageDays(pr.createdAt) > STALE_AFTER_DAYS).length,
    abandonedPullRequests: raw.pullRequests.filter((pr) => !pr.mergedAt && pr.closedAt).length,
    oldestOpen: oldest && { pr: oldest, days: ageDays(oldest.createdAt) },
    branches,
    branchCommits: branches.reduce((s, b) => s + b.aheadBy, 0),
  };
}

function countKinds(commits: RawCommit[]): Record<CommitKind, number> {
  const kinds: Record<CommitKind, number> = { feat: 0, fix: 0, refactor: 0, test: 0, docs: 0, chore: 0, other: 0 };
  for (const c of commits) kinds[classifyCommit(c.message)]++;
  return kinds;
}

function languageShares(raw: RawActivity): Wrap["languages"] {
  const byName = new Map<string, { color: string | null; commits: number }>();
  for (const repo of raw.repositories) {
    if (!repo.language) continue;
    const entry = byName.get(repo.language.name) ?? { color: repo.language.color, commits: 0 };
    entry.commits += repo.commits;
    byName.set(repo.language.name, entry);
  }
  const total = [...byName.values()].reduce((sum, l) => sum + l.commits, 0);
  return [...byName.entries()]
    .map(([name, { color, commits }]) => ({ name, color, share: total ? commits / total : 0 }))
    .filter((l) => l.share > 0)
    .sort((a, b) => b.share - a.share);
}

function indexOfMax(values: number[]): number | null {
  let best = -1;
  for (let i = 0; i < values.length; i++) if (values[i] > 0 && (best < 0 || values[i] > values[best])) best = i;
  return best < 0 ? null : best;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
