"use client";

import type { ReactNode } from "react";
import { providerName, providerWords } from "@/lib/provider";
import { stripConventionalPrefix } from "@/lib/wrap/commits";
import type { CommitKind, GitHubBadge, Mood, Wrap } from "@/lib/wrap/types";
import { SquareBurst } from "../effects/square-burst";
import { TerminalBoot } from "../effects/terminal-boot";
import { CountUp, HourClock, MonthBars, WeekBars, YearGrid } from "./visuals";

export interface Palette {
  bg: string;
  fg: string;
  accent: string;
}

export const PALETTES = {
  ink: { bg: "#121110", fg: "#f6f2ea", accent: "#ff4a1c" },
  vermilion: { bg: "#ff4a1c", fg: "#ffffff", accent: "#ffd84a" },
  cobalt: { bg: "#1f3cff", fg: "#ffffff", accent: "#ffd84a" },
  sun: { bg: "#ffd84a", fg: "#121110", accent: "#ff4a1c" },
  pink: { bg: "#ff5c8a", fg: "#121110", accent: "#1f3cff" },
  paper: { bg: "#f6f2ea", fg: "#121110", accent: "#ff4a1c" },
  night: { bg: "#0c0b14", fg: "#f3eee6", accent: "#ff5c8a" },
} satisfies Record<string, Palette>;

const BADGE_LABELS: Record<GitHubBadge, string> = {
  "github-star": "GitHub Star",
  "campus-expert": "Campus Expert",
  "bounty-hunter": "Security Bug Bounty Hunter",
  "developer-program": "Developer Program Member",
  sponsors: "Open to sponsors",
};

const MOOD_PALETTE: Record<Mood, Palette> = {
  night: PALETTES.night,
  dawn: PALETTES.sun,
  hype: PALETTES.vermilion,
  steady: PALETTES.cobalt,
  craft: PALETTES.pink,
};

export interface CardDef {
  id: string;
  label: string;
  palette: Palette;
  /** How long the card stays before auto-advancing. */
  duration: number;
  render: (active: boolean) => ReactNode;
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const KIND_LABEL: Record<CommitKind, string> = {
  feat: "Features",
  fix: "Fixes",
  refactor: "Refactors",
  test: "Tests",
  docs: "Docs",
  chore: "Chores",
  other: "Other",
};
const KIND_COLOR: Record<CommitKind, string> = {
  feat: "#ff4a1c",
  fix: "#121110",
  refactor: "#1f3cff",
  test: "#ff5c8a",
  docs: "#ffffff",
  chore: "#8a8178",
  other: "#d9cfbf",
};

const pct = (n: number) => `${Math.round(n * 100)}%`;
export const fmt = (n: number) => n.toLocaleString("en");
export const clock = (h: number) => `${String(h).padStart(2, "0")}:00`;
const firstName = (w: Wrap) => (w.user.name || w.user.login).split(" ")[0];
export const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

/** One line about when someone does their best work, by peak local hour. */
export function powerHourVibe(hour: number): string {
  if (hour < 5) return "Prime time is past midnight. The servers are quiet; you are not.";
  if (hour < 9) return "Up before the standup.";
  if (hour < 12) return "Peak focus, mid-morning.";
  if (hour < 17) return "Afternoon flow state.";
  if (hour < 21) return "The evening shift is yours.";
  return "Late-night deploys, by the glow of the terminal.";
}

export function formatDuration(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours * 10) / 10} h`;
  return `${Math.round((hours / 24) * 10) / 10} days`;
}

/** Shared card frame: a heading line, then the card's figure, then a footnote. */
export function Frame({ kicker, children, foot }: { kicker: ReactNode; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="flex h-full flex-col justify-between gap-[4cqw] p-[7cqw] pt-[20cqw]">
      <h2 className="display text-[9.5cqw] leading-[1] font-bold [text-wrap:balance]">{kicker}</h2>
      <div className="flex min-h-0 flex-1 flex-col justify-center">{children}</div>
      {foot && <div className="text-[4.2cqw] leading-snug opacity-85">{foot}</div>}
    </div>
  );
}

export function Mini({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div>
      <div className="display tabular text-[11cqw]">{value}</div>
      <div className="text-[3.6cqw] opacity-80">{label}</div>
    </div>
  );
}

export function buildCards(w: Wrap): CardDef[] {
  // Card text is written GitHub's way; a GitLab year says merge requests.
  const say = (text: string) => providerWords(text, w.provider);
  const cards: CardDef[] = [];
  const add = (card: CardDef) => cards.push(card);
  const t = w.time;
  const name = firstName(w);

  add({
    id: "intro",
    label: "Intro",
    palette: PALETTES.ink,
    duration: 6500,
    render: (active) => (
      <div className="flex h-full flex-col justify-between p-[7cqw] pt-[20cqw]">
        <TerminalBoot
          active={active}
          className="rounded-[3cqw] bg-white/[0.06] p-[4cqw] text-[3.4cqw] leading-relaxed ring-1 ring-white/10"
          lines={[
            `git wrap --year ${w.year}`,
            `reading ${w.projects.length} ${w.projects.length === 1 ? "project" : "projects"} for @${w.user.login}…`,
            w.headline.includesPrivate
              ? `${fmt(w.headline.value)} contributions · ${fmt(w.restricted)} private`
              : say(`${fmt(w.totals.commits)} commits · ${fmt(w.pullRequests.merged)} PRs merged`),
            `✓ your year is wrapped`,
          ]}
        />
        <div className="relative mx-auto w-[40cqw]">
          <div className="absolute inset-[-4cqw] animate-[spin_18s_linear_infinite] rounded-full border-[1.8cqw] border-dashed border-sun" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${w.user.avatarUrl}${w.user.avatarUrl.includes("?") ? "&" : "?"}s=400`}
            alt=""
            className="aspect-square w-full animate-rise rounded-full object-cover"
          />
        </div>
        <div>
          <div className="display animate-rise text-[30cqw] text-vermilion">{w.year}</div>
          <p className="mt-[2cqw] text-[5.4cqw] leading-tight font-semibold">
            {name}, your year{w.project ? ` on ${w.project}` : " in code"} is ready{w.organization ? ` at ${w.organization}` : ""}.
          </p>
        </div>
      </div>
    ),
  });

  if (w.headline.includesPrivate) {
    add({
      id: "contributions",
      label: "Contributions",
      palette: PALETTES.vermilion,
      duration: 6500,
      render: (active) => (
        <Frame
          kicker="You made"
          foot={say(
            `${fmt(w.restricted)} of them happened in private repos. GitHub counts them, but keeps the details private, so this wrap does too.`,
          )}
        >
          <div className="display text-[30cqw] leading-[0.85]">
            <CountUp value={w.totals.contributions} active={active} />
          </div>
          <div className="display text-[11cqw] text-sun">contributions</div>
          <div className="mt-[6cqw] grid grid-cols-2 gap-[4cqw]">
            <Mini value={<CountUp value={w.calendar.activeDays} active={active} />} label="days you showed up" />
            <Mini value={<CountUp value={w.restricted} active={active} />} label={say("in private repos")} />
          </div>
        </Frame>
      ),
    });
  } else
    add({
      id: "commits",
      label: "Commits",
      palette: PALETTES.vermilion,
      duration: 6500,
      render: (active) => (
        <Frame
          kicker="You pushed"
          foot={`+${fmt(w.totals.additions)} / −${fmt(w.totals.deletions)} lines across ${w.repositories.length} repositories.`}
        >
          <div className="display text-[30cqw] leading-[0.85]">
            <CountUp value={w.totals.commits} active={active} />
          </div>
          <div className="display text-[11cqw] text-sun">commits</div>
          <div className="mt-[6cqw] grid grid-cols-2 gap-[4cqw]">
            <Mini value={<CountUp value={w.calendar.activeDays} active={active} />} label="days you showed up" />
            <Mini value={<CountUp value={w.totals.contributions} active={active} />} label="contributions in total" />
          </div>
        </Frame>
      ),
    });

  if (t.sampleSize >= 5 && t.peakHour !== null) {
    const peak = t.peakHour;
    const vibe = powerHourVibe(peak);
    add({
      id: "clock",
      label: "Power hour",
      palette: PALETTES.night,
      duration: 7000,
      render: () => (
        <Frame
          kicker={
            <>
              Your power hour: <span className="text-pink">{clock(peak)}</span>
            </>
          }
          foot={`${vibe} Based on ${fmt(t.sampleSize)} commits, in your own timezone.`}
        >
          <div className="mx-auto w-[86cqw]">
            <HourClock hours={t.hours} peak={peak} accent={PALETTES.night.accent} ink={PALETTES.night.fg} />
          </div>
        </Frame>
      ),
    });

    add({
      id: "after-hours",
      label: "After hours",
      palette: PALETTES.cobalt,
      duration: 7500,
      render: (active) => (
        <Frame
          kicker="After hours"
          foot={
            t.latestCommit && (
              <div className="rounded-[3cqw] bg-black/25 p-[4cqw]">
                <div className="text-[3.6cqw] opacity-80">
                  Latest you were seen: <b>{t.latestCommit.localTime}</b> on a {WEEKDAYS[t.latestCommit.weekday - 1]}
                </div>
                <div className="mt-[1.5cqw] line-clamp-2 font-mono text-[3.8cqw]">{stripConventionalPrefix(t.latestCommit.message)}</div>
              </div>
            )
          }
        >
          <div className="display text-[34cqw] leading-[0.85] text-sun">
            <CountUp value={Math.round(t.afterHoursShare * 100)} active={active} suffix="%" />
          </div>
          <p className="text-[5cqw] font-semibold">of your commits came outside working hours.</p>
          <div className="mt-[6cqw] grid grid-cols-3 gap-[3cqw]">
            <Mini value={fmt(t.lateNight)} label="after 10pm" />
            <Mini value={fmt(t.weekend)} label="on weekends" />
            <Mini value={fmt(t.earlyMorning)} label="before 8am" />
          </div>
        </Frame>
      ),
    });
  }

  // Commit times give the truest week; without enough of them (private repos a
  // personal sign-in can't read), the calendar still knows which days you worked.
  const week =
    t.sampleSize >= 5 && t.peakWeekday !== null
      ? { days: t.weekdays, peak: t.peakWeekday, unit: "commits", weekendShare: t.weekendShare }
      : w.totals.contributions >= 20 && w.calendar.peakWeekday !== null
        ? { days: w.calendar.weekdays, peak: w.calendar.peakWeekday, unit: "contributions", weekendShare: w.calendar.weekendShare }
        : null;
  if (week) {
    const day = WEEKDAYS[week.peak];
    add({
      id: "week",
      label: "Your week",
      palette: PALETTES.sun,
      duration: 6000,
      render: () => (
        <Frame
          kicker={<>{day}s were your thing</>}
          foot={`${fmt(week.days[week.peak])} ${week.unit} on ${day}s. ${week.weekendShare > 0.15 ? "Weekends too, apparently." : "Weekends stayed mostly quiet."}`}
        >
          <div className="h-[70cqw]">
            <WeekBars weekdays={week.days} peak={week.peak} accent={PALETTES.sun.accent} ink={PALETTES.sun.fg} />
          </div>
        </Frame>
      ),
    });
  }

  if (w.calendar.activeDays > 0) {
    const s = w.calendar.longestStreak;
    add({
      id: "calendar",
      label: "Your year",
      palette: PALETTES.paper,
      duration: 6500,
      render: (active) => (
        <Frame
          kicker={
            <>
              <CountUp value={w.calendar.activeDays} active={active} /> days you showed up
            </>
          }
          foot={
            w.calendar.busiestDay &&
            `Busiest day: ${shortDate(w.calendar.busiestDay.date)}, with ${w.calendar.busiestDay.count} contributions.`
          }
        >
          <YearGrid days={w.calendar.days} ink={PALETTES.paper.fg} accent={PALETTES.paper.accent} />
          {s && (
            <div className="mt-[7cqw] flex items-end gap-[3cqw]">
              <div className="display text-[26cqw] leading-[0.8] text-vermilion">{s.days}</div>
              <div className="pb-[1.5cqw] text-[4.6cqw] leading-tight font-semibold">
                day streak
                <br />
                <span className="font-normal opacity-75">
                  {shortDate(s.start)} to {shortDate(s.end)}
                </span>
              </div>
            </div>
          )}
        </Frame>
      ),
    });
  }

  if (w.calendar.busiestMonth !== null) {
    const m = w.calendar.busiestMonth;
    add({
      id: "months",
      label: "Months",
      palette: PALETTES.pink,
      duration: 6000,
      render: () => (
        <Frame
          kicker={<>{MONTHS[m]} was your month</>}
          foot={`${fmt(w.calendar.months[m])} contributions in ${MONTHS[m]}. Active in ${w.calendar.activeMonths} of 12 months.`}
        >
          <div className="h-[72cqw]">
            <MonthBars months={w.calendar.months} peak={m} ink={PALETTES.pink.fg} accent={PALETTES.pink.accent} />
          </div>
        </Frame>
      ),
    });
  }

  const langs = w.languages.filter((l) => l.share >= 0.01).slice(0, 5);
  if (langs.length >= 2) {
    const top = langs[0];
    add({
      id: "languages",
      label: "Languages",
      palette: PALETTES.paper,
      duration: 6500,
      render: (active) => (
        <Frame kicker="You spoke mostly" foot={`Weighted by your commits: each repository counts as its main language.`}>
          <div className="display text-[20cqw] leading-[0.85] [text-wrap:balance]" style={{ color: top.color ?? PALETTES.paper.accent }}>
            {top.name}
          </div>
          <div className="display text-[9cqw]">
            <CountUp value={Math.round(top.share * 100)} active={active} suffix="%" /> of your commits
          </div>
          <ul className="mt-[7cqw] flex flex-col gap-[3cqw]">
            {langs.slice(1).map((l) => (
              <li key={l.name}>
                <div className="mb-[1cqw] flex items-baseline justify-between text-[4.2cqw] font-semibold">
                  <span>{l.name}</span>
                  <span className="tabular opacity-70">{Math.round(l.share * 100)}%</span>
                </div>
                <div className="h-[2.6cqw] overflow-hidden rounded-full bg-ink/10">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.max(3, (l.share / top.share) * 100)}%`, background: l.color ?? PALETTES.paper.fg }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Frame>
      ),
    });
  }

  if (w.pullRequests.opened > 0) {
    const pr = w.pullRequests;
    add({
      id: "pull-requests",
      label: say("Pull requests"),
      palette: PALETTES.ink,
      duration: 7500,
      render: (active) => (
        <Frame
          kicker={
            <>
              <span className="text-vermilion">
                <CountUp value={pr.merged} active={active} />
              </span>{" "}
              {say("pull requests merged")}
            </>
          }
          foot={
            pr.biggest && (
              <div className="rounded-[3cqw] border border-white/20 p-[4cqw]">
                <div className="text-[3.6cqw] opacity-75">
                  Your biggest merge · +{fmt(pr.biggest.additions)} / −{fmt(pr.biggest.deletions)}
                </div>
                <div className="mt-[1cqw] line-clamp-2 text-[4.4cqw] font-semibold">{pr.biggest.title}</div>
              </div>
            )
          }
        >
          <div className="grid grid-cols-2 gap-x-[4cqw] gap-y-[6cqw]">
            <Mini value={fmt(pr.opened)} label="opened" />
            <Mini value={pr.mergeRate === null ? "–" : pct(pr.mergeRate)} label="merge rate" />
            <Mini value={pr.medianHoursToMerge === null ? "–" : formatDuration(pr.medianHoursToMerge)} label="typical time to merge" />
            <Mini value={pr.fastestMerge ? formatDuration(pr.fastestMerge.hours) : "–"} label="fastest merge" />
          </div>
        </Frame>
      ),
    });
  }

  if (w.reviews.given > 0) {
    const r = w.reviews;
    const blocks = [
      { label: "approved", value: r.approvals, bg: "#ffd84a", fg: "#121110" },
      { label: "changes requested", value: r.changesRequested, bg: "#ff4a1c", fg: "#ffffff" },
      { label: "comments", value: r.comments, bg: "#ffffff", fg: "#121110" },
    ];
    const total = Math.max(1, r.approvals + r.changesRequested + r.comments);
    add({
      id: "reviews",
      label: "Reviews",
      palette: PALETTES.cobalt,
      duration: 7000,
      render: (active) => (
        <Frame
          kicker={
            <>
              You reviewed <CountUp value={r.forOthers} active={active} /> {say("pull requests")} for {r.peopleHelped} teammates
            </>
          }
          foot={
            r.changesRequested > 0
              ? `${r.changesRequested} times you said "not yet". Good code needs a good gatekeeper.`
              : "Every approval kept the team moving."
          }
        >
          <div className="flex h-[62cqw] flex-col gap-[2cqw]">
            {blocks.map((b, i) => (
              <div
                key={b.label}
                className="flex min-h-[13cqw] items-center justify-between rounded-[3cqw] px-[4cqw]"
                style={{ flex: Math.max(b.value / total, 0.18), background: b.bg, color: b.fg, animation: `rise .6s ${i * 0.1}s both` }}
              >
                <span className="text-[4.4cqw] font-semibold">{b.label}</span>
                <span className="display tabular text-[10cqw]">{fmt(b.value)}</span>
              </div>
            ))}
          </div>
        </Frame>
      ),
    });
  }

  const kinds = (Object.entries(w.commitKinds) as [CommitKind, number][])
    .filter(([k, n]) => n > 0 && k !== "other")
    .sort((a, b) => b[1] - a[1]);
  if (kinds.length >= 2) {
    const total = kinds.reduce((s, [, n]) => s + n, 0);
    const [topKind] = kinds[0];
    add({
      id: "kinds",
      label: "What you shipped",
      palette: PALETTES.sun,
      duration: 6500,
      render: () => (
        <Frame
          kicker={<>Mostly {KIND_LABEL[topKind].toLowerCase()}</>}
          foot="Read from your commit messages. Conventional prefixes like feat: and fix: count first."
        >
          <div className="flex h-[16cqw] w-full overflow-hidden rounded-[3cqw] border-[0.8cqw] border-ink">
            {kinds.map(([kind, n]) => (
              <div key={kind} style={{ flex: n, background: KIND_COLOR[kind] }} title={`${KIND_LABEL[kind]}: ${n}`} />
            ))}
          </div>
          <ul className="mt-[6cqw] grid grid-cols-2 gap-[3cqw]">
            {kinds.slice(0, 6).map(([kind, n]) => (
              <li key={kind} className="flex items-center gap-[2.5cqw]">
                <span
                  className="size-[5cqw] shrink-0 rounded-[1.2cqw] border-[0.6cqw] border-ink"
                  style={{ background: KIND_COLOR[kind] }}
                />
                <span className="text-[4.4cqw] font-semibold">{KIND_LABEL[kind]}</span>
                <span className="tabular ml-auto text-[4.4cqw]">{pct(n / total)}</span>
              </li>
            ))}
          </ul>
        </Frame>
      ),
    });
  }

  if (w.projects.length > 0) {
    const projects = w.projects.slice(0, 5);
    const max = Math.max(1, ...projects.map((p) => p.commits));
    add({
      id: "projects",
      label: "Projects",
      palette: PALETTES.paper,
      duration: 8000,
      render: () => (
        <Frame
          kicker={
            <>
              {w.projects.length === 1 ? "One project" : `${w.projects.length} projects`}
              <span className="text-vermilion">,</span> all yours
            </>
          }
          foot={
            w.languages.length > 0 && (
              <div className="flex flex-wrap gap-[2cqw]">
                {w.languages.slice(0, 4).map((l) => (
                  <span
                    key={l.name}
                    className="inline-flex items-center gap-[1.5cqw] rounded-full border border-ink/20 px-[3cqw] py-[1cqw] text-[3.6cqw] font-semibold"
                  >
                    <span className="size-[2.8cqw] rounded-full" style={{ background: l.color ?? "#8a8178" }} />
                    {l.name} {pct(l.share)}
                  </span>
                ))}
              </div>
            )
          }
        >
          <ol className="flex flex-col gap-[3.6cqw]">
            {projects.map((p, i) => (
              <li key={p.name} style={{ animation: `rise .6s ${i * 0.08}s both` }}>
                <div className="flex items-center gap-[2cqw]">
                  {p.isPrivate && <LockIcon />}
                  <span className="truncate text-[4.6cqw] font-bold">{p.name.split("/")[1] ?? p.name}</span>
                  <span className="tabular ml-auto shrink-0 text-[3.8cqw] font-semibold">{fmt(p.commits)} commits</span>
                </div>
                <div className="mt-[1.2cqw] h-[2.4cqw] rounded-full bg-ink/10">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(p.commits / max) * 100}%`, background: i === 0 ? PALETTES.paper.accent : PALETTES.paper.fg }}
                  />
                </div>
                {p.branches && (
                  <div className="mt-[1.4cqw] flex flex-wrap items-center gap-[1.5cqw] text-[3.2cqw]">
                    {p.branches.development && <BranchChip name={p.branches.development} />}
                    {p.branches.development && <span aria-hidden="true">→</span>}
                    <BranchChip name={p.branches.production ?? "main"} live />
                    <span className="opacity-70">{fmt(p.branches.productionCommits)} live</span>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </Frame>
      ),
    });
  }

  const ship = w.shipping;
  if (ship && ship.productionCommits > 0) {
    const share = ship.developmentCommits ? Math.min(1, ship.productionCommits / ship.developmentCommits) : 1;
    const prod = ship.productionBranches.length === 1 ? ship.productionBranches[0] : "production";
    const dev = ship.developmentBranches.length === 1 ? ship.developmentBranches[0] : "dev";
    add({
      id: "shipped",
      label: "Shipped",
      palette: PALETTES.ink,
      duration: 8000,
      render: (active) => (
        <Frame
          kicker={
            <>
              Your code is <span className="text-sun">live</span>
            </>
          }
          foot={`Counted on each project's production branch (${ship.productionBranches.join(", ")}). Real people are using what you built.`}
        >
          <div className="display text-[30cqw] leading-[0.85] text-vermilion">
            <CountUp value={ship.productionCommits} active={active} />
          </div>
          <p className="text-[5cqw] font-semibold">
            of your commits reached production, across {ship.liveProjects} {ship.liveProjects === 1 ? "project" : "projects"}.
          </p>

          {/* The pipeline: dev branch → production branch */}
          <div className="mt-[7cqw] flex items-stretch gap-[2cqw]" aria-hidden="true">
            {ship.developmentBranches.length > 0 && (
              <>
                <div className="flex-1 rounded-[3cqw] border-[0.5cqw] border-white/25 p-[3.5cqw]">
                  <div className="font-mono text-[3.4cqw] opacity-70">{dev}</div>
                  <div className="display tabular mt-[1cqw] text-[9cqw]">{fmt(ship.developmentCommits)}</div>
                  <div className="text-[3.2cqw] opacity-70">commits built</div>
                </div>
                <div className="flex w-[12cqw] flex-col items-center justify-center">
                  <div className="relative h-[0.8cqw] w-full overflow-hidden rounded-full bg-white/15">
                    <div className="ship-flow absolute inset-y-0 w-1/2 rounded-full bg-sun" />
                  </div>
                  <span className="mt-[1.5cqw] text-[3.4cqw] font-bold text-sun">{pct(share)}</span>
                </div>
              </>
            )}
            <div className="flex-1 rounded-[3cqw] bg-sun p-[3.5cqw] text-ink">
              <div className="font-mono text-[3.4cqw] font-semibold">{prod}</div>
              <div className="display tabular mt-[1cqw] text-[9cqw]">{fmt(ship.productionCommits)}</div>
              <div className="text-[3.2cqw] font-semibold">commits live</div>
            </div>
          </div>
          {ship.shippedPullRequests > 0 && (
            <p className="mt-[4cqw] text-[4cqw]">
              Plus <b>{fmt(ship.shippedPullRequests)}</b> pull {ship.shippedPullRequests === 1 ? "request" : "requests"} merged straight
              into {prod}.
            </p>
          )}
        </Frame>
      ),
    });
  }

  const u = w.unmerged;
  if (u.branches.length > 0 || u.stalePullRequests > 0) {
    const headline = u.branchCommits > 0 ? u.branchCommits : u.openPullRequests;
    add({
      id: "unmerged",
      label: "Still in branches",
      palette: PALETTES.sun,
      duration: 8000,
      render: (active) => (
        <Frame
          kicker="Still waiting in branches"
          foot={say("Unmerged work is invisible work. Open the PR, merge it, or let it go. Future you will thank you.")}
        >
          <div className="display text-[28cqw] leading-[0.85] text-vermilion">
            <CountUp value={headline} active={active} />
          </div>
          <p className="text-[5cqw] font-semibold">
            {u.branchCommits > 0
              ? `commits across ${u.branches.length} ${u.branches.length === 1 ? "branch" : "branches"} that never reached the main line.`
              : say("pull requests still open.")}
          </p>
          <ul className="mt-[5cqw] flex flex-col gap-[2cqw]">
            {u.branches.slice(0, 3).map((b) => (
              <li
                key={`${b.repository}:${b.name}`}
                className="flex items-center gap-[2.5cqw] rounded-[2.5cqw] bg-ink/8 px-[3cqw] py-[2cqw]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[3.6cqw] font-semibold">{b.name}</span>
                  <span className="block truncate text-[3.2cqw] opacity-70">
                    {b.repository.split("/")[1]} · last touched {shortDate(b.lastCommitAt.slice(0, 10))}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="display tabular block text-[6cqw] leading-none">+{fmt(b.aheadBy)}</span>
                  <span className="block text-[2.9cqw] font-semibold">{b.hasOpenPullRequest ? "PR open" : "no PR"}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-[4cqw] grid grid-cols-3 gap-[3cqw]">
            <Mini value={fmt(u.openPullRequests)} label={say("PRs open")} />
            <Mini value={fmt(u.stalePullRequests)} label="open 2+ weeks" />
            <Mini value={fmt(u.abandonedPullRequests)} label="closed, unmerged" />
          </div>
        </Frame>
      ),
    });
  }

  const r = w.recognition;
  if (r) {
    const fresh = r.starsThisYear?.count
      ? `${r.starsThisYear.atLeast ? "At least " : ""}${fmt(r.starsThisYear.count)} of them landed in ${w.year}.`
      : null;
    const people = [
      r.followers > 0 && `${fmt(r.followers)} ${r.followers === 1 ? "follower" : "followers"}`,
      r.sponsors > 0 && `${fmt(r.sponsors)} ${r.sponsors === 1 ? "sponsor" : "sponsors"}`,
    ].filter(Boolean);
    add({
      id: "stars",
      label: "Stars",
      palette: PALETTES.sun,
      duration: 7000,
      render: (active) => (
        <Frame
          kicker={r.stars > 0 ? "Your code earned" : `${providerName(w.provider)} noticed you`}
          foot={[fresh, people.length ? `${people.join(" and ")} keep up with your work.` : null].filter(Boolean).join(" ") || undefined}
        >
          {r.stars > 0 && (
            <div className="flex items-baseline gap-[3cqw]">
              <span aria-hidden="true" className="display text-[20cqw] leading-none text-vermilion">
                ★
              </span>
              <span className="display text-[26cqw] leading-[0.85]">
                <CountUp value={r.stars} active={active} />
              </span>
            </div>
          )}
          {r.stars > 0 && <div className="display text-[9cqw]">{r.stars === 1 ? "star" : "stars"}</div>}
          {r.topRepositories.some((repo) => repo.stars > 0) && (
            <ul className="mt-[6cqw] space-y-[2.4cqw]">
              {r.topRepositories
                .filter((repo) => repo.stars > 0)
                .map((repo) => (
                  <li
                    key={repo.name}
                    className="flex items-center justify-between gap-[3cqw] rounded-[2.4cqw] bg-ink/10 px-[4cqw] py-[2.6cqw]"
                  >
                    <span className="truncate text-[4.2cqw] font-semibold">{repo.name.split("/")[1]}</span>
                    <span className="display shrink-0 text-[5.4cqw]">★ {fmt(repo.stars)}</span>
                  </li>
                ))}
            </ul>
          )}
          {r.badges.length > 0 && (
            <div className="mt-[5cqw] flex flex-wrap gap-[2cqw]">
              {r.badges.map((b) => (
                <span key={b} className="rounded-full bg-ink px-[3.6cqw] py-[1.6cqw] text-[3.6cqw] font-semibold text-sun">
                  {BADGE_LABELS[b]}
                </span>
              ))}
            </div>
          )}
        </Frame>
      ),
    });
  }

  const nickPalette = MOOD_PALETTE[w.nickname.mood];
  add({
    id: "nickname",
    label: "Your nickname",
    palette: nickPalette,
    duration: 8500,
    render: (active) => (
      <div className="relative flex h-full flex-col justify-between p-[7cqw] pt-[20cqw]">
        <SquareBurst active={active} delay={650} />
        <p className="display animate-fade text-[9cqw] font-bold">In {w.year}, you were</p>
        <div>
          <div
            className="display animate-rise text-[22cqw] leading-[0.85] [text-wrap:balance] [animation-delay:600ms]"
            style={{ color: nickPalette.accent }}
          >
            {w.nickname.title}
          </div>
          <p className="mt-[4cqw] animate-rise text-[5cqw] leading-snug [animation-delay:1100ms]">{w.nickname.blurb}</p>
        </div>
        {w.badges.length > 0 && (
          <div className="flex animate-fade flex-wrap gap-[2cqw] [animation-delay:1600ms]">
            {w.badges.map((b) => (
              <span
                key={b.id}
                className="rounded-full border-[0.5cqw] px-[3.5cqw] py-[1.4cqw] text-[3.8cqw] font-semibold"
                style={{ borderColor: nickPalette.fg }}
              >
                {b.title}
              </span>
            ))}
          </div>
        )}
      </div>
    ),
  });

  return cards;
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[3.8cqw] shrink-0" fill="currentColor" aria-label="Private">
      <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 0 1 6 0v3z" />
    </svg>
  );
}

function BranchChip({ name, live = false }: { name: string; live?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-[1cqw] rounded-full px-[2.2cqw] py-[0.6cqw] font-mono font-semibold ${live ? "bg-vermilion text-white" : "bg-ink/10"}`}
    >
      {live && <span className="size-[1.6cqw] rounded-full bg-white" />}
      {name}
    </span>
  );
}

/** Plain-text summary for the Copy button. */
export function shareText(w: Wrap): string {
  const parts = [
    `My ${w.year} in code${w.organization ? ` at ${w.organization}` : ""}: ${fmt(w.headline.value)} ${w.headline.label}`,
    w.pullRequests.merged ? providerWords(`${fmt(w.pullRequests.merged)} PRs merged`, w.provider) : null,
    w.calendar.activeDays ? `${fmt(w.calendar.activeDays)} active days` : null,
    w.reviews.forOthers ? `${fmt(w.reviews.forOthers)} reviews for teammates` : null,
    w.shipping?.productionCommits ? `${fmt(w.shipping.productionCommits)} commits live in production` : null,
    w.calendar.longestStreak ? `a ${w.calendar.longestStreak.days}-day streak` : null,
  ].filter(Boolean);
  return `${parts.join(", ")}. Nickname: ${w.nickname.title}.`;
}
