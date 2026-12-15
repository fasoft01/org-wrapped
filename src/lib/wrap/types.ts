/**
 * Shapes shared by the GitHub fetchers (which produce `RawActivity`) and the
 * pure wrap engine (which turns it into a `Wrap`). Nothing in this file talks
 * to the network, so it is safe to import from client components.
 */
import type { Provider } from "../provider";

export interface WorkSchedule {
  /** First working hour, inclusive (0-23), in the author's local time. */
  startHour: number;
  /** End of the working day, exclusive (1-24). */
  endHour: number;
  /** ISO weekdays that are working days: 1 = Monday ... 7 = Sunday. */
  workDays: number[];
}

export const DEFAULT_SCHEDULE: WorkSchedule = {
  startHour: 8,
  endHour: 18,
  workDays: [1, 2, 3, 4, 5],
};

export interface RawCommit {
  oid: string;
  /** Git author timestamp with the author's own UTC offset, e.g. 2026-03-11T21:05:33+02:00. */
  authoredDate: string;
  message: string;
  additions: number;
  deletions: number;
  repository: string;
  url: string;
}

export interface RawPullRequest {
  number: number;
  title: string;
  url: string;
  repository: string;
  createdAt: string;
  mergedAt: string | null;
  closedAt: string | null;
  additions: number;
  deletions: number;
  /** The branch the pull request targets, e.g. main or dev. */
  baseRefName?: string;
}

export type ReviewState = "APPROVED" | "CHANGES_REQUESTED" | "COMMENTED" | "DISMISSED" | "PENDING";

export interface RawReview {
  state: ReviewState;
  submittedAt: string;
  /** Login of the pull request's author; null when that account was deleted. */
  pullRequestAuthor: string | null;
  repository: string;
}

export interface RawRepositoryContribution {
  name: string;
  url: string;
  isPrivate: boolean;
  language: { name: string; color: string | null } | null;
  commits: number;
  /** Branch picture for the repos we looked into; absent for the long tail. */
  branches?: RepositoryBranches;
}

export interface RepositoryBranches {
  defaultBranch: string | null;
  production: string | null;
  development: string | null;
  /** This person's commits in the year reachable from each branch. */
  productionCommits: number;
  developmentCommits: number | null;
}

export interface RawUnmergedBranch {
  repository: string;
  name: string;
  /** ISO time of the branch's latest commit. */
  lastCommitAt: string;
  /** Commits on the branch that its project's dev (or production) branch doesn't have. */
  aheadBy: number;
  /** Whether an open pull request is waiting on it. */
  hasOpenPullRequest: boolean;
}

export interface CalendarDay {
  date: string; // YYYY-MM-DD
  count: number;
}

/** GitHub's own recognition programs, as flags on the user's profile. */
export type GitHubBadge = "github-star" | "campus-expert" | "bounty-hunter" | "developer-program" | "sponsors";

export interface RawRecognition {
  followers: number;
  sponsors: number;
  /** Stars on the person's own public, non-fork repositories. */
  stars: number;
  /** Their most-starred repositories, most first. */
  topRepositories: { name: string; url: string; stars: number }[];
  /**
   * Stars given during the wrap's year across their top repositories. Null when
   * GitHub withholds star dates from this token.
   */
  starsThisYear: { count: number; atLeast: boolean } | null;
  badges: GitHubBadge[];
}

export interface RawActivity {
  user: { login: string; name: string | null; avatarUrl: string };
  year: number;
  /** Where the activity was read. Missing means GitHub. */
  provider?: Provider;
  /** Org login when the wrap is scoped to one organization. */
  organization: string | null;
  /** Project name when the wrap is scoped to one project's repositories. */
  project?: string | null;
  totals: {
    commits: number;
    pullRequests: number;
    reviews: number;
    issues: number;
    /** Contributions GitHub counts but hides from this viewer (private repos they can't see). */
    restricted: number;
  };
  calendar: CalendarDay[];
  repositories: RawRepositoryContribution[];
  commits: RawCommit[];
  pullRequests: RawPullRequest[];
  reviews: RawReview[];
  /** Branches this person last pushed to that hold commits never merged anywhere. */
  unmergedBranches?: RawUnmergedBranch[];
  /** Stars, followers and GitHub programs. Missing when the lookup failed. */
  recognition?: RawRecognition;
  /** True when the fetchers hit a page cap, so detail lists are a sample of the year. */
  truncated: boolean;
  /** Parts GitHub couldn't return this time (e.g. "reviews"); the wrap is built without them. */
  missing?: string[];
}

export type CommitKind = "feat" | "fix" | "refactor" | "test" | "docs" | "chore" | "other";

export interface Nickname {
  id: string;
  title: string;
  blurb: string;
  /** 0-1, how strongly the person earned it; the highest becomes the headline nickname. */
  score: number;
  mood: Mood;
}

/** Drives each card's palette and the soundtrack. */
export type Mood = "night" | "dawn" | "hype" | "steady" | "craft";

export interface Project {
  name: string;
  url: string;
  isPrivate: boolean;
  language: { name: string; color: string | null } | null;
  commits: number;
  mergedPullRequests: number;
  /** Merged pull requests that targeted the production branch. */
  shippedPullRequests: number;
  branches: RepositoryBranches | null;
}

export interface Wrap {
  user: RawActivity["user"];
  year: number;
  /** Where the year happened, so the story names the right site. */
  provider: Provider;
  organization: string | null;
  /** Project name when the wrap covers one project's repositories only. */
  project: string | null;
  truncated: boolean;
  /** Parts GitHub couldn't return this time; the cover says so. */
  missing: string[];
  /** Contributions in private repos the viewer's token can't read: GitHub shares only this count. */
  restricted: number;

  /**
   * The number the wrap leads with. Commits, unless most of the year happened in
   * private repos the token can't read: then total contributions, which do
   * include that private work (GitHub's calendar counts it, without details).
   */
  headline: { value: number; label: "commits" | "contributions"; includesPrivate: boolean };

  /** Stars and GitHub programs worth celebrating; null when there is nothing to show. */
  recognition: RawRecognition | null;

  totals: {
    commits: number;
    pullRequests: number;
    mergedPullRequests: number;
    reviews: number;
    issues: number;
    contributions: number;
    additions: number;
    deletions: number;
  };

  time: {
    /** Commits per local hour 0-23. */
    hours: number[];
    /** Commits per ISO weekday, index 0 = Monday. */
    weekdays: number[];
    peakHour: number | null;
    peakWeekday: number | null;
    afterHours: number;
    afterHoursShare: number;
    lateNight: number;
    earlyMorning: number;
    weekend: number;
    weekendShare: number;
    /** Commits on Friday from 4pm: the brave ones. */
    fridayLate: number;
    /** The commit made closest to 4am: the "you were still up?" moment. */
    latestCommit: { localTime: string; weekday: number; message: string; url: string } | null;
    sampleSize: number;
  };

  calendar: {
    activeDays: number;
    longestStreak: { days: number; start: string; end: string } | null;
    currentStreak: number;
    busiestDay: CalendarDay | null;
    /** Contributions per month, index 0 = January. */
    months: number[];
    busiestMonth: number | null;
    activeMonths: number;
    /** Contributions per ISO weekday from the calendar (private work included), index 0 = Monday. */
    weekdays: number[];
    peakWeekday: number | null;
    weekendShare: number;
    days: CalendarDay[];
  };

  pullRequests: {
    opened: number;
    merged: number;
    mergeRate: number | null;
    medianHoursToMerge: number | null;
    biggest: RawPullRequest | null;
    fastestMerge: { pr: RawPullRequest; hours: number } | null;
  };

  reviews: {
    given: number;
    approvals: number;
    changesRequested: number;
    comments: number;
    forOthers: number;
    peopleHelped: number;
  };

  commitKinds: Record<CommitKind, number>;
  repositories: RawRepositoryContribution[];
  /** Every project worked on, busiest first, with what reached production. */
  projects: Project[];
  /** Work that never made it in: open, stale and abandoned pull requests, and unmerged branches. */
  unmerged: {
    openPullRequests: number;
    /** Open for more than 14 days. */
    stalePullRequests: number;
    /** Closed without being merged. */
    abandonedPullRequests: number;
    oldestOpen: { pr: RawPullRequest; days: number } | null;
    branches: RawUnmergedBranch[];
    /** Commits sitting in those branches. */
    branchCommits: number;
  };
  /** Totals across projects with branch data; null when there was none. */
  shipping: {
    productionCommits: number;
    developmentCommits: number;
    shippedPullRequests: number;
    /** Distinct production branch names, e.g. ["main"]. */
    productionBranches: string[];
    developmentBranches: string[];
    /** Projects with at least one of this person's commits in production. */
    liveProjects: number;
  } | null;
  languages: { name: string; color: string | null; share: number }[];

  nickname: Nickname;
  badges: Nickname[];
}
