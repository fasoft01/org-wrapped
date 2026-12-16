import {
  isVerified,
  KEEP_AFTER_END,
  ordinal,
  type Award,
  type PlayerStats,
  type Results,
  type Showdown,
  type ShowdownMode,
  type SprintScore,
} from "./logic";

/**
 * What a player keeps from a finished showdown: where they placed, their nickname, the side prizes
 * they won and the badges that go with their place. Kept per player long after the showdown itself
 * expires, so anyone who played can come back for their awards and share their card.
 */

export interface Badge {
  id: "champion" | "runner-up" | "third" | "top-10" | "finisher" | "host" | "verified";
  emoji: string;
  title: string;
}

export interface Trophy {
  code: string;
  name: string;
  mode: ShowdownMode;
  year: number;
  endsAt: number;
  login: string;
  avatarUrl: string;
  place: number;
  /** How many played. */
  of: number;
  score: number;
  nickname: { title: string; blurb: string };
  stats: PlayerStats;
  sprint: SprintScore | null;
  /** The side prizes this player won. */
  awards: Award[];
  badges: Badge[];
}

export function badgesFor(place: number, of: number, opts: { host: boolean; verified: boolean }): Badge[] {
  const badges: Badge[] = [];
  if (place === 1) badges.push({ id: "champion", emoji: "👑", title: "Champion" });
  else if (place === 2) badges.push({ id: "runner-up", emoji: "🥈", title: "Runner-up" });
  else if (place === 3) badges.push({ id: "third", emoji: "🥉", title: "Third place" });
  else if (place <= 10 && of > 10) badges.push({ id: "top-10", emoji: "🔟", title: "Top 10" });
  else badges.push({ id: "finisher", emoji: "🏁", title: "Finisher" });
  if (opts.host) badges.push({ id: "host", emoji: "🎤", title: "Host" });
  if (opts.verified) badges.push({ id: "verified", emoji: "✅", title: "Verified on GitHub" });
  return badges;
}

/** Every player's trophy from a showdown's results. */
export function trophiesFrom(showdown: Showdown, results: Results): Trophy[] {
  const of = results.ranking.length;
  return results.ranking.map((p) => ({
    code: showdown.code,
    name: showdown.name,
    mode: showdown.mode,
    year: showdown.year,
    endsAt: showdown.endsAt,
    login: p.login,
    avatarUrl: p.avatarUrl,
    place: p.place,
    of,
    score: p.score,
    nickname: p.nickname,
    stats: p.stats,
    sprint: p.sprint,
    awards: results.awards.filter((a) => a.login.toLowerCase() === p.login.toLowerCase()),
    badges: badgesFor(p.place, of, {
      host: showdown.createdBy.toLowerCase() === p.login.toLowerCase(),
      verified: isVerified(p),
    }),
  }));
}

export const scoreText = (t: Pick<Trophy, "mode" | "score">) =>
  t.mode === "sprint" ? `${t.score.toLocaleString("en")} pts` : `${t.score.toLocaleString("en")} contributions`;

/** What goes with the card when it's shared. */
export function shareLine(t: Trophy): string {
  const prizes = t.awards.length ? ` and won ${t.awards.map((a) => `${a.emoji} ${a.title}`).join(", ")}` : "";
  return `I came ${ordinal(t.place)} of ${t.of} in "${t.name}"${prizes}. Nickname: ${t.nickname.title} 🏆`;
}

/** Newest showdown first. */
export const byNewest = (a: Trophy, b: Trophy) => b.endsAt - a.endsAt;

/** Whether the showdown's own page is still up: it goes 30 days after the end, the trophy stays. */
export const showdownPageLives = (t: Pick<Trophy, "endsAt">, now = Date.now()) => now < t.endsAt + KEEP_AFTER_END;
