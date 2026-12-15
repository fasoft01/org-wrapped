/**
 * Showdowns: someone starts one, developers join with their GitHub account, and when the
 * time is up a leaderboard is revealed with everyone's nickname.
 *
 *  - "year": ranks each player's year so far on the stats that can include private work
 *    (contributions, then streak, then active days), from a snapshot taken when they joined.
 *  - "sprint": ranks only what people do between the start and the end, from their public
 *    GitHub events: 1 point a commit pushed, 3 a pull request opened, 2 a review.
 *
 * Everything here is pure, so it can be tested without GitHub or a store.
 */

export type ShowdownMode = "year" | "sprint";
/** Public: anyone with the page can join. Private: anyone can watch, only the creator adds players. */
export type ShowdownVisibility = "public" | "private";

export interface Showdown {
  code: string;
  name: string;
  mode: ShowdownMode;
  /** GitHub login of whoever started it. */
  createdBy: string;
  /** Milliseconds since the epoch. */
  startsAt: number;
  endsAt: number;
  maxPlayers: number;
  /** The year "year" mode ranks. */
  year: number;
  /** Missing on showdowns made before this existed: those are public. */
  visibility?: ShowdownVisibility;
}

export const isPrivate = (s: Pick<Showdown, "visibility">) => s.visibility === "private";
export const isCreator = (s: Pick<Showdown, "createdBy">, login: string | null | undefined) =>
  Boolean(login) && s.createdBy.toLowerCase() === login!.toLowerCase();

export interface PlayerStats {
  contributions: number;
  longestStreak: number;
  activeDays: number;
  /** 0-1 share of commits outside working hours. */
  afterHoursShare: number;
  reviewsForOthers: number;
  pullRequestsMerged: number;
  /** Whether GitHub counted private work in these numbers. */
  privateWork: boolean;
}

export interface Player {
  login: string;
  name: string | null;
  avatarUrl: string;
  joinedAt: number;
  nickname: { title: string; blurb: string };
  stats: PlayerStats;
  /**
   * Joined by signing in with this GitHub account (✓), rather than by someone typing the username.
   * Players from before this existed all signed in, so a missing value counts as verified.
   */
  verified?: boolean;
}

export const isVerified = (p: Player) => p.verified !== false;

export interface SprintScore {
  commits: number;
  pullRequests: number;
  reviews: number;
  points: number;
}

export interface RankedPlayer extends Player {
  place: number;
  /** What the ranking is by: contributions (year) or points (sprint). */
  score: number;
  sprint: SprintScore | null;
}

export interface Award {
  id: "night-owl" | "streak" | "reviewer" | "shipper" | "sprinter";
  emoji: string;
  title: string;
  login: string;
  detail: string;
}

export interface Results {
  computedAt: number;
  ranking: RankedPlayer[];
  awards: Award[];
}

export const MAX_PLAYERS = 50;
export const CREATES_PER_DAY = 3;
/** Usernames one visitor may type into one showdown, so nobody fills it with strangers. */
export const USERNAME_JOINS_PER_VISITOR = 5;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const DURATIONS = {
  "30m": 30 * MINUTE,
  "1h": HOUR,
  "2h": 2 * HOUR,
  "3h": 3 * HOUR,
  "24h": 24 * HOUR,
  "7d": 7 * 24 * HOUR,
} as const;
export type DurationId = keyof typeof DURATIONS | "custom";
const MIN_LENGTH = 15 * MINUTE;
const MAX_LENGTH = 30 * 24 * HOUR;
/** How long a showdown is kept after its reveal. */
export const KEEP_AFTER_END = 30 * 24 * HOUR;

// Codes people can read out loud: no 0/O, 1/I/L.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE = /^[A-HJKMNP-Z2-9]{6}$/;

export function newCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return Array.from(random(6), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export function isCode(value: string): boolean {
  return CODE.test(value);
}

export type CreateInput = { name?: unknown; mode?: unknown; duration?: unknown; endsAt?: unknown; visibility?: unknown };

/** Checks what someone typed into the form; returns the showdown's settings or what's wrong. */
export function parseCreate(
  input: CreateInput,
  now: number,
): { ok: true; name: string; mode: ShowdownMode; endsAt: number; visibility: ShowdownVisibility } | { ok: false; error: string } {
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 3 || name.length > 60) return { ok: false, error: "Give it a name of 3 to 60 characters." };
  const mode = input.mode === "sprint" ? "sprint" : input.mode === "year" ? "year" : null;
  if (!mode) return { ok: false, error: "Pick what counts: the year so far, or a sprint." };

  let endsAt: number;
  if (typeof input.duration === "string" && input.duration in DURATIONS) {
    endsAt = now + DURATIONS[input.duration as keyof typeof DURATIONS];
  } else if (input.duration === "custom" && typeof input.endsAt === "string" && !Number.isNaN(Date.parse(input.endsAt))) {
    endsAt = Date.parse(input.endsAt);
  } else {
    return { ok: false, error: "Pick when the results come out." };
  }
  if (endsAt - now < MIN_LENGTH) return { ok: false, error: "The reveal needs to be at least 15 minutes away." };
  if (endsAt - now > MAX_LENGTH) return { ok: false, error: "The reveal can be at most 30 days away." };
  return { ok: true, name, mode, endsAt, visibility: input.visibility === "private" ? "private" : "public" };
}

export const EXTENSIONS = { "30m": 30 * MINUTE, "1h": HOUR, "3h": 3 * HOUR, "24h": 24 * HOUR } as const;
export type ExtensionId = keyof typeof EXTENSIONS;

/**
 * A new reveal time for a running showdown: later by a preset, or a picked time. It can only move
 * later, and a showdown runs at most 30 days from its start.
 */
export function parseExtend(
  showdown: Pick<Showdown, "startsAt" | "endsAt">,
  input: { by?: unknown; endsAt?: unknown },
  now: number,
): { ok: true; endsAt: number } | { ok: false; error: string } {
  if (now >= showdown.endsAt) return { ok: false, error: "This showdown has already ended." };
  let endsAt: number;
  if (typeof input.by === "string" && input.by in EXTENSIONS) endsAt = showdown.endsAt + EXTENSIONS[input.by as ExtensionId];
  else if (typeof input.endsAt === "string" && !Number.isNaN(Date.parse(input.endsAt))) endsAt = Date.parse(input.endsAt);
  else return { ok: false, error: "Pick how much longer it should run." };
  if (endsAt <= showdown.endsAt) return { ok: false, error: "The new time has to be later than the current one." };
  if (endsAt - showdown.startsAt > MAX_LENGTH) return { ok: false, error: "A showdown can run for at most 30 days." };
  return { ok: true, endsAt };
}

/** Stats a player's year ranking is decided by, in order. */
const yearKey = (p: Player) => [p.stats.contributions, p.stats.longestStreak, p.stats.activeDays];

export function rankYear(players: Player[]): RankedPlayer[] {
  return placed(
    [...players].sort((a, b) => compareKeys(yearKey(b), yearKey(a)) || a.joinedAt - b.joinedAt),
    (p) => yearKey(p),
    (p) => ({ ...p, score: p.stats.contributions, sprint: null }),
  );
}

export function rankSprint(players: Player[], scores: Map<string, SprintScore>): RankedPlayer[] {
  const score = (p: Player) => scores.get(p.login.toLowerCase()) ?? { commits: 0, pullRequests: 0, reviews: 0, points: 0 };
  const key = (p: Player) => [score(p).points, score(p).pullRequests, score(p).commits];
  return placed(
    [...players].sort((a, b) => compareKeys(key(b), key(a)) || a.joinedAt - b.joinedAt),
    key,
    (p) => ({ ...p, score: score(p).points, sprint: score(p) }),
  );
}

/** Numbers places in sorted order; equal keys share a place (1, 2, 2, 4). */
function placed(sorted: Player[], key: (p: Player) => number[], build: (p: Player) => Omit<RankedPlayer, "place">): RankedPlayer[] {
  let place = 0;
  return sorted.map((p, i) => {
    if (i === 0 || compareKeys(key(sorted[i - 1]), key(p)) !== 0) place = i + 1;
    return { ...build(p), place };
  });
}

function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** A public GitHub event, as /users/{login}/events/public returns it (only the parts used). */
export interface GitHubEvent {
  type: string;
  created_at: string;
  payload?: { size?: number; commits?: unknown[]; action?: string };
}

/** Commits counted per push at most, so one giant push can't win a sprint on its own. */
const MAX_COMMITS_PER_PUSH = 20;

export function sprintScore(events: GitHubEvent[], from: number, to: number): SprintScore {
  let commits = 0;
  let pullRequests = 0;
  let reviews = 0;
  for (const e of events) {
    const at = Date.parse(e.created_at);
    if (Number.isNaN(at) || at < from || at > to) continue;
    if (e.type === "PushEvent") {
      const size = typeof e.payload?.size === "number" ? e.payload.size : (e.payload?.commits?.length ?? 1);
      commits += Math.min(MAX_COMMITS_PER_PUSH, Math.max(1, size));
    } else if (e.type === "PullRequestEvent" && e.payload?.action === "opened") {
      pullRequests++;
    } else if (e.type === "PullRequestReviewEvent") {
      reviews++;
    }
  }
  return { commits, pullRequests, reviews, points: commits + pullRequests * 3 + reviews * 2 };
}

/** The side prizes: whoever leads each, if anyone scored at all. Ties go to whoever joined first. */
export function pickAwards(ranking: RankedPlayer[]): Award[] {
  const best = (value: (p: RankedPlayer) => number) =>
    ranking.reduce<RankedPlayer | null>((top, p) => (value(p) > 0 && (!top || value(p) > value(top)) ? p : top), null);
  const awards: Award[] = [];
  const add = (id: Award["id"], emoji: string, title: string, winner: RankedPlayer | null, detail: (p: RankedPlayer) => string) => {
    if (winner) awards.push({ id, emoji, title, login: winner.login, detail: detail(winner) });
  };
  add(
    "night-owl",
    "🦉",
    "Night Owl",
    best((p) => p.stats.afterHoursShare),
    (p) => `${Math.round(p.stats.afterHoursShare * 100)}% after hours`,
  );
  add(
    "streak",
    "🔥",
    "Longest streak",
    best((p) => p.stats.longestStreak),
    (p) => `${p.stats.longestStreak} days in a row`,
  );
  add(
    "reviewer",
    "👀",
    "Top reviewer",
    best((p) => p.stats.reviewsForOthers),
    (p) => `${p.stats.reviewsForOthers} reviews for others`,
  );
  add(
    "shipper",
    "🚀",
    "Most PRs merged",
    best((p) => p.stats.pullRequestsMerged),
    (p) => `${p.stats.pullRequestsMerged} merged`,
  );
  add(
    "sprinter",
    "⚡",
    "Most commits in the sprint",
    best((p) => p.sprint?.commits ?? 0),
    (p) => `${p.sprint?.commits ?? 0} commits`,
  );
  return awards;
}

export function computeResults(showdown: Showdown, players: Player[], scores: Map<string, SprintScore> | null, now: number): Results {
  const ranking = showdown.mode === "sprint" ? rankSprint(players, scores ?? new Map()) : rankYear(players);
  return { computedAt: now, ranking, awards: pickAwards(ranking) };
}

/** Whether the reveal time has passed. */
export function hasEnded(showdown: Pick<Showdown, "endsAt">, now = Date.now()): boolean {
  return now >= showdown.endsAt;
}

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
}

export type BoardRow = { kind: "player"; player: RankedPlayer } | { kind: "gap"; hidden: number };

/**
 * Which rows a long leaderboard shows: the top `top`, then the rows around `me` (so whoever is
 * 27th sees themselves and who to catch), with gaps standing in for the rest.
 */
export function boardRows(ranking: RankedPlayer[], me: string | null, top = 10, around = 2): BoardRow[] {
  const at = me ? ranking.findIndex((p) => p.login.toLowerCase() === me.toLowerCase()) : -1;
  const keep = new Set<number>();
  for (let i = 0; i < Math.min(top, ranking.length); i++) keep.add(i);
  if (at >= 0) for (let i = Math.max(0, at - around); i <= Math.min(ranking.length - 1, at + around); i++) keep.add(i);
  // A gap of one row hides nothing worth hiding: show it.
  for (let i = 1; i < ranking.length - 1; i++) if (!keep.has(i) && keep.has(i - 1) && keep.has(i + 1)) keep.add(i);

  const rows: BoardRow[] = [];
  let hidden = 0;
  ranking.forEach((player, i) => {
    if (keep.has(i)) {
      if (hidden) rows.push({ kind: "gap", hidden });
      hidden = 0;
      rows.push({ kind: "player", player });
    } else hidden++;
  });
  if (hidden) rows.push({ kind: "gap", hidden });
  return rows;
}

/** How far `me` is behind the next place up, in the board's own score; null at the top. */
export function gapToNextPlace(ranking: RankedPlayer[], me: string): { place: number; behind: number; login: string } | null {
  const at = ranking.findIndex((p) => p.login.toLowerCase() === me.toLowerCase());
  if (at <= 0) return null;
  const mine = ranking[at];
  const above = ranking
    .slice(0, at)
    .reverse()
    .find((p) => p.place < mine.place);
  if (!above) return null;
  return { place: above.place, behind: Math.max(0, above.score - mine.score), login: above.login };
}
