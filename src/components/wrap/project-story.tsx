"use client";

import { useMemo, useState } from "react";
import type { ProjectGroup, ProjectMemberStats, ProjectStats } from "@/lib/wrap/projects";
import { projectShareText } from "@/lib/wrap/projects";
import type { Mood } from "@/lib/wrap/types";
import { SquareBurst } from "../effects/square-burst";
import { TerminalBoot } from "../effects/terminal-boot";
import { clock, fmt, formatDuration, Frame, Mini, MONTHS, PALETTES, powerHourVibe, shortDate, WEEKDAYS, type CardDef } from "./cards";
import { StoryPlayer } from "./story";
import { CountUp, HourClock, MonthBars, WeekBars } from "./visuals";

interface Props {
  org: string;
  year: number;
  project: ProjectGroup;
  stats: ProjectStats;
  backHref: string;
}

/** The project's own story: the team's year on these repositories. */
export function ProjectStory({ org, year, project, stats, backHref }: Props) {
  const cards = useMemo(() => buildProjectCards(org, year, project, stats), [org, year, project, stats]);
  const mood: Mood = stats.afterHoursShare > 0.35 ? "night" : stats.weekendShare > 0.2 ? "craft" : "hype";
  return (
    <StoryPlayer
      cards={cards}
      owner={{ avatarUrl: `https://github.com/${encodeURIComponent(org)}.png`, label: `${org} · ${project.name}` }}
      cover={{
        kicker: `${org} · ${project.repos.length} ${project.repos.length === 1 ? "repository" : "repositories"}`,
        title: `${project.name}, ${year} wrapped`,
      }}
      mood={mood}
      backHref={backHref}
    />
  );
}

const avatar = (m: Pick<ProjectMemberStats, "avatarUrl" | "login">, size = 96) =>
  m.avatarUrl
    ? `${m.avatarUrl}${m.avatarUrl.includes("?") ? "&" : "?"}s=${size}`
    : `https://github.com/${encodeURIComponent(m.login)}.png?size=${size}`;

function Person({ m, value, unit, big = false }: { m: ProjectMemberStats; value: number; unit: string; big?: boolean }) {
  const size = big ? "size-[16cqw]" : "size-[11cqw]";
  return (
    <div className="flex items-center gap-[3cqw]">
      {m.anonymous ? (
        <span className={`${size} grid shrink-0 place-items-center rounded-full bg-current/15 text-[6cqw] font-bold`} aria-hidden="true">
          ?
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar(m)} alt="" className={`${size} shrink-0 rounded-full ring-[0.8cqw] ring-current/20`} />
      )}
      <div className="min-w-0 flex-1">
        <div className={`truncate font-bold ${big ? "text-[6cqw]" : "text-[4.6cqw]"}`}>
          {m.anonymous ? "A teammate" : m.isViewer ? "You" : (m.name ?? m.login)}
        </div>
        <div className="truncate text-[3.6cqw] opacity-75">{m.anonymous ? "name hidden" : `@${m.login}`}</div>
      </div>
      <div className="text-right">
        <div className={`display tabular ${big ? "text-[11cqw]" : "text-[7.5cqw]"} leading-none`}>{fmt(value)}</div>
        <div className="text-[3.2cqw] opacity-75">{unit}</div>
      </div>
    </div>
  );
}

export function buildProjectCards(org: string, year: number, project: ProjectGroup, s: ProjectStats): CardDef[] {
  const cards: CardDef[] = [];
  const add = (c: CardDef) => cards.push(c);
  const t = s.totals;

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
            `git wrap --project ${project.slug} --year ${year}`,
            `reading ${project.repos.length} ${project.repos.length === 1 ? "repository" : "repositories"} in ${org}…`,
            `${fmt(t.commits)} commits · ${fmt(t.mergedPullRequests)} PRs merged`,
            `✓ the team's year is wrapped`,
          ]}
        />
        <div className="flex flex-wrap gap-[1.6cqw]">
          {project.repos.slice(0, 8).map((r) => (
            <span key={r} className="rounded-full bg-white/10 px-[3cqw] py-[1.2cqw] text-[3.4cqw] font-semibold">
              {r}
            </span>
          ))}
          {project.repos.length > 8 && (
            <span className="rounded-full bg-white/10 px-[3cqw] py-[1.2cqw] text-[3.4cqw]">+{project.repos.length - 8}</span>
          )}
        </div>
        <div>
          <div className="display animate-rise text-[16cqw] leading-[0.9] [text-wrap:balance] text-vermilion">{project.name}</div>
          <p className="mt-[2cqw] text-[5.4cqw] leading-tight font-semibold">
            The team&apos;s {year}, by {fmt(t.contributors)} {t.contributors === 1 ? "person" : "people"}.
          </p>
        </div>
      </div>
    ),
  });

  add({
    id: "commits",
    label: "Commits",
    palette: PALETTES.vermilion,
    duration: 6500,
    render: (active) => (
      <Frame kicker="Together you pushed" foot={`+${fmt(t.additions)} / −${fmt(t.deletions)} lines across ${s.repos.length} repositories.`}>
        <div className="display text-[30cqw] leading-[0.85]">
          <CountUp value={t.commits} active={active} />
        </div>
        <div className="display text-[11cqw] text-sun">commits</div>
        <div className="mt-[6cqw] grid grid-cols-2 gap-[4cqw]">
          <Mini value={<CountUp value={t.contributors} active={active} />} label="contributors" />
          <Mini value={<CountUp value={t.mergedPullRequests} active={active} />} label="pull requests merged" />
        </div>
      </Frame>
    ),
  });

  const repos = s.repos.filter((r) => r.commits > 0).slice(0, 6);
  if (repos.length >= 2) {
    const max = Math.max(...repos.map((r) => r.commits));
    add({
      id: "repos",
      label: "Repositories",
      palette: PALETTES.cobalt,
      duration: 7000,
      render: () => (
        <Frame
          kicker={
            <>
              Most of the work went into <span className="text-sun">{repos[0].name}</span>
            </>
          }
          foot={`${repos[0].contributors} ${repos[0].contributors === 1 ? "person" : "people"} committed to it this year.`}
        >
          <ul className="flex flex-col gap-[3cqw]">
            {repos.map((r, i) => (
              <li key={r.name}>
                <div className="mb-[1cqw] flex items-baseline justify-between gap-[3cqw] text-[4cqw] font-semibold">
                  <span className="truncate">{r.name}</span>
                  <span className="tabular shrink-0">{fmt(r.commits)}</span>
                </div>
                <div className="h-[3cqw] overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full ${i === 0 ? "bg-sun" : "bg-white"}`}
                    style={{ width: `${Math.max(3, (r.commits / max) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Frame>
      ),
    });
  }

  const busiestMonth = s.months.indexOf(Math.max(...s.months));
  if (t.commits > 0) {
    add({
      id: "months",
      label: "Months",
      palette: PALETTES.pink,
      duration: 6000,
      render: () => (
        <Frame
          kicker={<>{MONTHS[busiestMonth]} was the busiest</>}
          foot={
            s.busiestDay
              ? `${fmt(s.months[busiestMonth])} commits in ${MONTHS[busiestMonth]}. Busiest day: ${shortDate(s.busiestDay.date)}, with ${s.busiestDay.count}.`
              : undefined
          }
        >
          <div className="h-[72cqw]">
            <MonthBars months={s.months} peak={busiestMonth} ink={PALETTES.pink.fg} accent={PALETTES.pink.accent} />
          </div>
        </Frame>
      ),
    });
  }

  if (t.commits >= 20 && s.peakHour !== null) {
    const peak = s.peakHour;
    add({
      id: "clock",
      label: "Power hour",
      palette: PALETTES.night,
      duration: 7000,
      render: () => (
        <Frame
          kicker={
            <>
              The team&apos;s power hour: <span className="text-pink">{clock(peak)}</span>
            </>
          }
          foot={`${powerHourVibe(peak)} ${Math.round(s.afterHoursShare * 100)}% of the project's commits landed after hours.`}
        >
          <div className="mx-auto w-[86cqw]">
            <HourClock hours={s.hours} peak={peak} accent={PALETTES.night.accent} ink={PALETTES.night.fg} />
          </div>
        </Frame>
      ),
    });
  }

  if (t.commits >= 20 && s.peakWeekday !== null) {
    const day = WEEKDAYS[s.peakWeekday];
    add({
      id: "week",
      label: "The team's week",
      palette: PALETTES.sun,
      duration: 6000,
      render: () => (
        <Frame
          kicker={<>{day}s were the team&apos;s thing</>}
          foot={`${fmt(s.weekdays[s.peakWeekday!])} commits on ${day}s. ${s.weekendShare > 0.1 ? "Weekends saw some action too." : "Weekends stayed mostly quiet."}`}
        >
          <div className="h-[70cqw]">
            <WeekBars weekdays={s.weekdays} peak={s.peakWeekday} accent={PALETTES.sun.accent} ink={PALETTES.sun.fg} />
          </div>
        </Frame>
      ),
    });
  }

  if (t.mergedPullRequests > 0) {
    const big = s.biggestPullRequest;
    add({
      id: "pull-requests",
      label: "Pull requests",
      palette: PALETTES.paper,
      duration: 7000,
      render: (active) => (
        <Frame
          kicker="Pull requests merged"
          foot={big ? `Biggest: "${big.title}" in ${big.repository}, +${fmt(big.additions)} / −${fmt(big.deletions)} lines.` : undefined}
        >
          <div className="display text-[30cqw] leading-[0.85] text-vermilion">
            <CountUp value={t.mergedPullRequests} active={active} />
          </div>
          <div className="mt-[6cqw] grid grid-cols-2 gap-[4cqw]">
            {s.medianHoursToMerge !== null && <Mini value={formatDuration(s.medianHoursToMerge)} label="typical time to merge" />}
            <Mini value={<CountUp value={t.reviews} active={active} />} label="reviews for teammates" />
          </div>
        </Frame>
      ),
    });
  }

  const podium = s.members.filter((m) => m.commits > 0).slice(0, 3);
  if (podium.length > 0) {
    add({
      id: "podium",
      label: "Top committers",
      palette: PALETTES.ink,
      duration: 7500,
      render: (active) => (
        <div className="relative h-full">
          <SquareBurst active={active} delay={500} />
          <Frame
            kicker="The people who carried it"
            foot={s.members.length > 3 ? `And ${s.members.length - 3} more who made it happen.` : "Every commit counted."}
          >
            <div className="flex flex-col gap-[5cqw]">
              {podium.map((m, i) => (
                <div key={m.login} className={`flex items-center gap-[3cqw] ${i === 0 ? "" : "opacity-90"}`}>
                  <span className={`display w-[8cqw] text-[9cqw] ${i === 0 ? "text-sun" : "text-paper/60"}`}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <Person m={m} value={m.commits} unit="commits" big={i === 0} />
                  </div>
                </div>
              ))}
            </div>
          </Frame>
        </div>
      ),
    });
  }

  const reviewer = s.members.toSorted((a, b) => b.reviewedForOthers - a.reviewedForOthers)[0];
  if (reviewer && reviewer.reviewedForOthers > 0) {
    add({
      id: "reviewer",
      label: "Review hero",
      palette: PALETTES.cobalt,
      duration: 6000,
      render: () => (
        <Frame kicker="The review hero" foot="Good code needs a good gatekeeper. This one kept the bar high.">
          <Person m={reviewer} value={reviewer.reviewedForOthers} unit="pull requests reviewed" big />
        </Frame>
      ),
    });
  }

  if (t.openPullRequests > 0) {
    add({
      id: "open",
      label: "Still waiting",
      palette: PALETTES.sun,
      duration: 6000,
      render: (active) => (
        <Frame kicker="Still waiting to land" foot="Open pull requests: help them over the line before they go stale.">
          <div className="display text-[30cqw] leading-[0.85]">
            <CountUp value={t.openPullRequests} active={active} />
          </div>
          <div className="display text-[9cqw]">open {t.openPullRequests === 1 ? "pull request" : "pull requests"}</div>
        </Frame>
      ),
    });
  }

  add({
    id: "summary",
    label: "Summary",
    palette: PALETTES.ink,
    duration: 0,
    render: () => <ProjectSummary project={project} year={year} stats={s} />,
  });

  return cards;
}

function ProjectSummary({ project, year, stats }: { project: ProjectGroup; year: number; stats: ProjectStats }) {
  const [copied, setCopied] = useState(false);
  const t = stats.totals;
  const top = stats.members[0];
  const items: [string, string][] = [
    [fmt(t.commits), "commits"],
    [fmt(t.mergedPullRequests), "PRs merged"],
    [fmt(t.contributors), "contributors"],
    [fmt(stats.repos.length), "repositories"],
    [fmt(t.reviews), "reviews"],
    [stats.peakHour === null ? "–" : clock(stats.peakHour), "power hour"],
  ];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(projectShareText(project, year, stats));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex h-full flex-col justify-between gap-[5cqw] p-[7cqw] pt-[20cqw]">
      <div className="rounded-[5cqw] bg-gradient-to-br from-vermilion to-[#ff7a3d] p-[6cqw] text-white">
        <div className="text-[3.6cqw] font-semibold opacity-85">{year} wrapped</div>
        <div className="display mt-[1cqw] text-[12cqw] leading-[0.9] [text-wrap:balance] text-sun">{project.name}</div>
        <div className="mt-[5cqw] grid grid-cols-3 gap-x-[3cqw] gap-y-[4cqw]">
          {items.map(([value, label]) => (
            <div key={label}>
              <div className="display tabular text-[8cqw] leading-none">{value}</div>
              <div className="text-[3.2cqw] opacity-85">{label}</div>
            </div>
          ))}
        </div>
        {top && !top.anonymous && (
          <div className="mt-[5cqw] text-[3.6cqw] opacity-90">Top committer: {top.isViewer ? "you" : `@${top.login}`}</div>
        )}
      </div>
      <button onClick={copy} className="h-[12cqw] min-h-11 rounded-full bg-paper text-[4.2cqw] font-bold text-ink">
        {copied ? "Copied to clipboard" : "Copy as text"}
      </button>
    </div>
  );
}
