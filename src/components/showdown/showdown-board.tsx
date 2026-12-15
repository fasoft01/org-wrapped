"use client";
/* eslint-disable @next/next/no-img-element -- GitHub avatars, already sized by GitHub. */

import { useState, useSyncExternalStore } from "react";
import { boardRows, gapToNextPlace, isVerified, ordinal, type RankedPlayer, type ShowdownMode } from "@/lib/showdown/logic";

const avatar = (url: string, size: number) => `${url}${url.includes("?") ? "&" : "?"}s=${size * 2}`;
const fmt = (n: number) => n.toLocaleString("en");
const MEDAL = ["🥇", "🥈", "🥉"];

/** Who "me" is for a visitor who joined by typing a username (they aren't signed in). */
export const rememberedKey = (code: string) => `showdown-me:${code}`;
const ME_EVENT = "showdown-me";
export function rememberMe(code: string, login: string) {
  try {
    localStorage.setItem(rememberedKey(code), login);
    window.dispatchEvent(new Event(ME_EVENT));
  } catch {
    /* private mode: just no highlight */
  }
}
function useRemembered(code: string): string | null {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener(ME_EVENT, onChange);
      window.addEventListener("storage", onChange);
      return () => {
        window.removeEventListener(ME_EVENT, onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    () => {
      try {
        return localStorage.getItem(rememberedKey(code));
      } catch {
        return null;
      }
    },
    () => null,
  );
}

function scoreText(mode: ShowdownMode, p: RankedPlayer) {
  return mode === "sprint" ? `${fmt(p.score)} pts` : fmt(p.score);
}
function scoreUnit(mode: ShowdownMode) {
  return mode === "sprint" ? "points" : "contributions";
}

/**
 * The standings while the clock runs: top 3 marked, my row highlighted wherever it is (top 10,
 * then the rows around me), arrows for whoever moved since the last update, and how far I am
 * from the next place.
 */
export function LiveBoard({
  code,
  ranking,
  viewer,
  mode,
  footer,
}: {
  code: string;
  ranking: RankedPlayer[];
  viewer: string | null;
  mode: ShowdownMode;
  footer?: React.ReactNode;
}) {
  const remembered = useRemembered(code);
  const meLogin = viewer ?? remembered;
  const me = meLogin ? ranking.find((p) => p.login.toLowerCase() === meLogin.toLowerCase()) : undefined;
  const [all, setAll] = useState(false);

  // Movement since the last update: kept by adjusting state while rendering, when the ranking changes.
  const key = ranking.map((p) => `${p.login}:${p.place}`).join("|");
  const [seen, setSeen] = useState(() => ({ key, places: placesOf(ranking), moves: {} as Record<string, number> }));
  if (seen.key !== key) {
    const places = placesOf(ranking);
    const moves: Record<string, number> = {};
    for (const [login, place] of Object.entries(places)) {
      const before = seen.places[login];
      if (before !== undefined && before !== place) moves[login] = before - place;
    }
    setSeen({ key, places, moves });
  }

  const rows = all ? ranking.map((player) => ({ kind: "player" as const, player })) : boardRows(ranking, me?.login ?? null);
  const unscored = ranking.length > 0 && ranking.every((p) => p.score === 0);
  const gap = me && !unscored ? gapToNextPlace(ranking, me.login) : null;

  return (
    <section aria-label="Live leaderboard" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="display text-3xl">Live standings</h2>
        <span className="flex items-center gap-2 rounded-full bg-vermilion/15 px-3 py-1 font-mono text-[11px] font-bold tracking-widest text-vermilion uppercase">
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-vermilion opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-vermilion" />
          </span>
          Live
        </span>
      </div>

      {unscored && (
        <p className="rounded-2xl bg-white/[0.04] px-4 py-3 text-center text-sm text-paper/70 ring-1 ring-white/10">
          {mode === "sprint"
            ? "Nobody's scored yet. The first push takes the lead ⚡"
            : "No contributions yet this year. Anyone could take it."}
        </p>
      )}

      {me && !unscored && (
        <div className="showdown-pop flex items-center gap-4 rounded-[24px] bg-sun p-4 text-ink sm:p-5">
          <div className="flex flex-col items-center">
            <span className="font-mono text-[10px] font-bold tracking-widest uppercase opacity-70">You</span>
            <span className="display text-5xl leading-none">#{me.place}</span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="flex min-w-0 items-center gap-2 font-bold">
              <span className="truncate">
                {ordinal(me.place)} of {ranking.length} · {me.nickname.title}
              </span>
              {!isVerified(me) && (
                <span className="shrink-0 rounded-full bg-ink/15 px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase">
                  Not claimed yet
                </span>
              )}
            </p>
            <p className="text-sm opacity-80">
              {me.place === 1
                ? "You're top of the board. Hold on 👑"
                : gap
                  ? gap.behind === 0
                    ? `Level with @${gap.login}. One more push for ${ordinal(gap.place)}!`
                    : `${fmt(gap.behind)} ${scoreUnit(mode)} behind @${gap.login} for ${ordinal(gap.place)}`
                  : "Keep shipping."}
            </p>
          </div>
        </div>
      )}

      {ranking.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-[28px] border-2 border-dashed border-white/15 px-6 py-10 text-center">
          <span className="text-4xl" aria-hidden="true">
            🏟️
          </span>
          <p className="font-semibold">The board is empty</p>
          <p className="text-sm text-paper/60">Be the first in, then share the link.</p>
        </div>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {rows.map((row, i) =>
            row.kind === "gap" ? (
              <li key={`gap-${i}`} className="flex items-center gap-3 px-4 py-1 text-xs text-paper/40">
                <span className="h-px flex-1 border-t border-dashed border-white/15" />
                {row.hidden} more
                <span className="h-px flex-1 border-t border-dashed border-white/15" />
              </li>
            ) : (
              <StandingRow
                key={row.player.login}
                p={row.player}
                mode={mode}
                mine={row.player.login === me?.login}
                unscored={unscored}
                move={seen.moves[row.player.login] ?? 0}
              />
            ),
          )}
        </ol>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-paper/45">
        {ranking.length > 12 ? (
          <button onClick={() => setAll((v) => !v)} className="font-semibold text-paper/70 underline underline-offset-4 hover:text-paper">
            {all ? "Show the short board" : `Show all ${ranking.length}`}
          </button>
        ) : (
          <span />
        )}
        {footer}
      </div>
    </section>
  );
}

function sprintDetail(s: { commits: number; pullRequests: number; reviews: number }): string {
  const parts = [`${s.commits} ${s.commits === 1 ? "commit" : "commits"}`];
  if (s.pullRequests) parts.push(`${s.pullRequests} PR${s.pullRequests === 1 ? "" : "s"}`);
  if (s.reviews) parts.push(`${s.reviews} review${s.reviews === 1 ? "" : "s"}`);
  return parts.join(" · ");
}

function placesOf(ranking: RankedPlayer[]): Record<string, number> {
  return Object.fromEntries(ranking.map((p) => [p.login, p.place]));
}

/** One leaderboard row, live or final. `delay` staggers it into a reveal. */
export function StandingRow({
  p,
  mode,
  mine,
  move = 0,
  delay,
  unscored = false,
}: {
  p: RankedPlayer;
  mode: ShowdownMode;
  mine: boolean;
  move?: number;
  delay?: number;
  /** Nobody has scored yet (a sprint that just started): no places, no medals. */
  unscored?: boolean;
}) {
  const top = !unscored && p.place <= 3;
  const tone = mine
    ? "bg-sun/15 ring-2 ring-sun"
    : top && p.place === 1
      ? "bg-gradient-to-r from-sun/20 to-white/[0.03] ring-1 ring-sun/40"
      : top
        ? "bg-white/[0.07] ring-1 ring-white/15"
        : "bg-white/[0.03] ring-1 ring-white/[0.07]";
  return (
    <li
      className={`showdown-rise flex items-center gap-3 rounded-2xl px-3 py-2.5 sm:px-4 ${tone}`}
      style={delay === undefined ? undefined : { animationDelay: `${delay}ms` }}
    >
      <span className="display tabular w-9 shrink-0 text-center text-2xl">
        {unscored ? (
          <span className="text-paper/30">–</span>
        ) : top ? (
          <span aria-label={ordinal(p.place)}>{MEDAL[p.place - 1]}</span>
        ) : (
          <span className="text-paper/55">{p.place}</span>
        )}
      </span>
      <img
        src={avatar(p.avatarUrl, 40)}
        alt=""
        width={40}
        height={40}
        className={`size-10 shrink-0 rounded-full bg-white/10 ${top && p.place === 1 ? "ring-2 ring-sun" : ""}`}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1 font-semibold">
          <span className="truncate">@{p.login}</span>
          {isVerified(p) && (
            <span title="Signed in with GitHub" className="shrink-0 text-[#3ddc84]">
              ✓<span className="sr-only"> signed in</span>
            </span>
          )}
          {mine && <span className="shrink-0 rounded-full bg-sun px-1.5 text-[10px] font-bold text-ink uppercase">You</span>}
        </span>
        <span className="truncate text-xs text-sun/90">{p.nickname.title}</span>
      </span>
      {move !== 0 && (
        <span
          className={`showdown-pop shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold ${move > 0 ? "bg-[#3ddc84]/15 text-[#3ddc84]" : "bg-vermilion/15 text-vermilion"}`}
          aria-label={move > 0 ? `up ${move}` : `down ${-move}`}
        >
          {move > 0 ? "▲" : "▼"}
          {Math.abs(move)}
        </span>
      )}
      <span className="shrink-0 text-right">
        <span className="tabular block font-bold">{scoreText(mode, p)}</span>
        <span className="block text-[11px] text-paper/45">
          {mode === "sprint" && p.sprint ? sprintDetail(p.sprint) : `${p.stats.longestStreak}d streak`}
        </span>
      </span>
    </li>
  );
}
