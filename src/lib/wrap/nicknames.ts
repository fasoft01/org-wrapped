import type { Nickname, Wrap } from "./types";

type Stats = Omit<Wrap, "nickname" | "badges">;

interface Rule {
  id: string;
  title: string;
  mood: Nickname["mood"];
  /** Returns 0 when the person doesn't qualify, else how strongly they do (0-1]. */
  score(s: Stats): number;
  blurb(s: Stats): string;
}

/** Rounds, but never up to 100%: "100% of your commits" must be literally true. */
const pct = (n: number) => `${n < 1 ? Math.min(99, Math.round(n * 100)) : 100}%`;
const fmt = (n: number) => n.toLocaleString("en");
const clamp = (n: number) => Math.max(0, Math.min(1, n));
/** Linear ramp: 0 at `from`, 1 at `to`. */
const ramp = (value: number, from: number, to: number) => clamp((value - from) / (to - from));
const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

const typedCommits = (s: Stats) =>
  s.commitKinds.feat + s.commitKinds.fix + s.commitKinds.refactor + s.commitKinds.test + s.commitKinds.docs + s.commitKinds.chore;

/**
 * Nicknames developers would put in their bio. Each needs a minimum amount of
 * evidence before it fires (three commits at midnight don't make anyone a
 * Midnight Committer), and scores are scaled so the headline nickname is the
 * trait that stands out most, not the first rule that matches.
 *
 * Tone: affectionate roast. Never mean, and never about the person, only the
 * habit. Contributions welcome: add a rule with a threshold and a test.
 */
export const RULES: Rule[] = [
  // ---- when you code -------------------------------------------------------
  {
    id: "night-owl",
    title: "Midnight Committer",
    mood: "night",
    score: (s) => (s.time.sampleSize >= 20 ? ramp(share(s.time.lateNight, s.time.sampleSize), 0.12, 0.4) : 0),
    blurb: (s) =>
      `${pct(share(s.time.lateNight, s.time.sampleSize))} of your commits landed between 10pm and 5am. Dark mode isn't a theme for you, it's a lifestyle.`,
  },
  {
    id: "early-bird",
    title: "Commits Before Coffee",
    mood: "dawn",
    score: (s) => (s.time.sampleSize >= 20 ? ramp(share(s.time.earlyMorning, s.time.sampleSize), 0.1, 0.35) : 0),
    blurb: (s) =>
      `${pct(share(s.time.earlyMorning, s.time.sampleSize))} of your commits were in before 8am. Your code was reviewed before standup started.`,
  },
  {
    id: "friday-deployer",
    title: "Friday Deployer",
    mood: "hype",
    score: (s) => (s.time.fridayLate >= 15 ? ramp(share(s.time.fridayLate, s.time.sampleSize), 0.06, 0.18) : 0),
    blurb: (s) => `${fmt(s.time.fridayLate)} commits on Friday after 4pm. Fearless. Possibly reckless. Definitely legendary.`,
  },
  {
    id: "weekend-warrior",
    title: "Weekend Pusher",
    mood: "hype",
    score: (s) => (s.time.sampleSize >= 20 ? ramp(s.time.weekendShare, 0.12, 0.35) : 0),
    blurb: (s) => `${fmt(s.time.weekend)} commits on Saturdays and Sundays. Touch grass? You touched git.`,
  },
  {
    id: "after-hours-hero",
    title: "Overtime Merchant",
    mood: "night",
    score: (s) => (s.time.sampleSize >= 30 ? ramp(s.time.afterHoursShare, 0.3, 0.6) * 0.9 : 0),
    blurb: (s) => `${pct(s.time.afterHoursShare)} of your commits came outside working hours. The office closed. Your terminal didn't.`,
  },
  {
    id: "balanced",
    title: "Logs Off at Five",
    mood: "steady",
    score: (s) => (s.time.sampleSize >= 40 && s.time.afterHoursShare <= 0.08 ? 0.55 : 0),
    blurb: (s) =>
      `Only ${pct(s.time.afterHoursShare)} of your commits were after hours. Shipping on time and sleeping well: the rarest stack.`,
  },

  // ---- what you ship -------------------------------------------------------
  {
    id: "straight-to-prod",
    title: "Straight to Prod",
    mood: "hype",
    score: (s) => {
      const ship = s.shipping;
      if (!ship || ship.productionCommits < 50) return 0;
      return ramp(share(ship.productionCommits, ship.developmentCommits), 0.6, 0.95);
    },
    blurb: (s) => `${fmt(s.shipping!.productionCommits)} of your commits are live in production. Real users, real code, yours.`,
  },
  {
    id: "bug-exterminator",
    title: "Bug Whisperer",
    mood: "craft",
    score: (s) => {
      const typed = typedCommits(s);
      return typed >= 15 && s.commitKinds.fix >= 10 ? ramp(share(s.commitKinds.fix, typed), 0.35, 0.65) : 0;
    },
    blurb: (s) => `${fmt(s.commitKinds.fix)} fixes shipped. "It works on my machine" never stood a chance.`,
  },
  {
    id: "feature-factory",
    title: "Feature Machine",
    mood: "hype",
    score: (s) => {
      const typed = typedCommits(s);
      return typed >= 15 && s.commitKinds.feat >= 10 ? ramp(share(s.commitKinds.feat, typed), 0.35, 0.65) : 0;
    },
    blurb: (s) => `${fmt(s.commitKinds.feat)} feature commits. Product asked, you shipped. Then you shipped some more.`,
  },
  {
    id: "declutterer",
    title: "Negative Lines Club",
    mood: "craft",
    score: (s) =>
      s.totals.deletions >= 2000 && s.totals.deletions >= s.totals.additions * 0.8
        ? ramp(share(s.totals.deletions, s.totals.additions), 0.8, 1.5)
        : 0,
    blurb: (s) => `You deleted ${fmt(s.totals.deletions)} lines. The best code is the code you removed.`,
  },
  {
    id: "test-pilot",
    title: "Test Pilot",
    mood: "craft",
    score: (s) => {
      const typed = typedCommits(s);
      return typed >= 20 && s.commitKinds.test >= 10 ? ramp(share(s.commitKinds.test, typed), 0.15, 0.35) : 0;
    },
    blurb: (s) => `${fmt(s.commitKinds.test)} test commits. You don't hope it works. You know it works.`,
  },
  {
    id: "big-pr",
    title: "The 4,000-Line PR",
    mood: "craft",
    score: (s) => {
      const big = s.pullRequests.biggest;
      return big ? ramp(big.additions + big.deletions, 2000, 8000) * 0.7 : 0;
    },
    blurb: (s) =>
      `Your biggest merge touched ${fmt(s.pullRequests.biggest!.additions + s.pullRequests.biggest!.deletions)} lines. Your reviewer still thinks about it.`,
  },

  // ---- how you work with the team -----------------------------------------
  {
    id: "code-guardian",
    title: "LGTM Dispenser",
    mood: "steady",
    score: (s) => {
      const r = s.reviews.forOthers;
      if (r < 20) return 0;
      return ramp(share(r, Math.max(1, s.pullRequests.opened)), 1, 4);
    },
    blurb: (s) =>
      `You reviewed ${fmt(s.reviews.forOthers)} pull requests for ${s.reviews.peopleHelped} teammates. Half the team's merges went through you.`,
  },
  {
    id: "gatekeeper",
    title: "Request Changes Enjoyer",
    mood: "craft",
    score: (s) => (s.reviews.changesRequested >= 10 ? ramp(s.reviews.changesRequested, 10, 60) : 0),
    blurb: (s) => `${fmt(s.reviews.changesRequested)} times you said "not yet". Production is safer because of you.`,
  },
  {
    id: "merge-machine",
    title: "Green Button Masher",
    mood: "hype",
    score: (s) => ramp(s.pullRequests.merged, 40, 200),
    blurb: (s) => `${fmt(s.pullRequests.merged)} pull requests merged. The merge button knows you by name.`,
  },
  {
    id: "speedrunner",
    title: "Merge Speedrunner",
    mood: "hype",
    score: (s) => {
      const m = s.pullRequests.medianHoursToMerge;
      return m !== null && s.pullRequests.merged >= 20 ? ramp(24 - m, 12, 22) * 0.8 : 0;
    },
    blurb: (s) =>
      `Your pull requests merged in ${Math.max(1, Math.round(s.pullRequests.medianHoursToMerge ?? 0))} hours, typically. Any% ship.`,
  },

  // ---- consistency ---------------------------------------------------------
  {
    id: "marathoner",
    title: "Green Squares Addict",
    mood: "steady",
    score: (s) => ramp(s.calendar.longestStreak?.days ?? 0, 14, 60),
    blurb: (s) => `A ${s.calendar.longestStreak?.days}-day streak. Your contribution graph has never looked better.`,
  },
  {
    id: "polyglot",
    title: "Full-Stack Polyglot",
    mood: "craft",
    score: (s) => (s.languages.length >= 4 ? ramp(s.languages.length, 4, 8) * 0.8 : 0),
    blurb: (s) =>
      `${s.languages.length} languages this year: ${s.languages
        .slice(0, 4)
        .map((l) => l.name)
        .join(", ")}. Context switching is your cardio.`,
  },
  {
    id: "steady-hand",
    title: "Always in the Logs",
    mood: "steady",
    score: (s) => (s.calendar.activeMonths >= 10 ? 0.4 + ramp(s.calendar.activeDays, 150, 260) * 0.4 : 0),
    blurb: (s) =>
      `Active in ${s.calendar.activeMonths} months, ${fmt(s.calendar.activeDays)} days in total. Quietly reliable, loudly appreciated.`,
  },

  {
    id: "star-magnet",
    title: "Star Magnet",
    mood: "hype",
    score: (s) => ((s.recognition?.stars ?? 0) >= 50 ? 0.5 + ramp(s.recognition!.stars, 50, 2000) * 0.5 : 0),
    blurb: (s) => {
      const r = s.recognition!;
      const fresh = r.starsThisYear?.count
        ? `, ${r.starsThisYear.atLeast ? "at least " : ""}${fmt(r.starsThisYear.count)} of them this year`
        : "";
      return `${fmt(r.stars)} stars on your repos${fresh}. Strangers bookmark your code to use later. That's the dream.`;
    },
  },
  {
    id: "private-repo-ghost",
    title: "Private Repo Ghost",
    mood: "night",
    score: (s) => (s.restricted >= 100 ? ramp(share(s.restricted, s.totals.contributions), 0.5, 0.95) * 0.85 : 0),
    blurb: (s) =>
      `${pct(share(s.restricted, s.totals.contributions))} of your ${fmt(s.totals.contributions)} contributions happened in private repos. The green squares are public; the work behind them is classified.`,
  },

  // ---- the gentle nudge (badges more than headlines) ------------------------
  {
    id: "branch-hoarder",
    title: "Branch Hoarder",
    mood: "craft",
    score: (s) => (s.unmerged.branches.length >= 4 ? ramp(s.unmerged.branchCommits, 20, 120) * 0.5 : 0),
    blurb: (s) =>
      `${s.unmerged.branches.length} branches with ${fmt(s.unmerged.branchCommits)} commits that never reached main. Somewhere, a great feature is waiting for its PR.`,
  },
];

const FALLBACK: Nickname = {
  id: "contributor",
  title: "git push Enthusiast",
  blurb: "Every commit counts, and you made yours. Next year, the graph goes greener.",
  score: 0,
  mood: "steady",
};

/** The headline nickname plus up to four runner-up badges, strongest first. */
export function awardNicknames(stats: Stats): { nickname: Nickname; badges: Nickname[] } {
  const earned = RULES.map((rule) => ({ rule, score: rule.score(stats) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ rule, score }) => ({ id: rule.id, title: rule.title, mood: rule.mood, score, blurb: rule.blurb(stats) }));

  if (earned.length === 0) return { nickname: FALLBACK, badges: [] };
  return { nickname: earned[0], badges: earned.slice(1, 5) };
}
