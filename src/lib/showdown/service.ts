import "server-only";
import type { Session } from "../auth/session";
import { getConfig } from "../config";
import { getPublicWrap, getViewer, getWrap } from "../data";
import { isValidLogin } from "../github/validate";
import { mapLimit } from "../github/client";
import type { Wrap } from "../wrap/types";
import {
  computeResults,
  CREATES_PER_DAY,
  isCode,
  isCreator,
  isPrivate,
  isVerified,
  KEEP_AFTER_END,
  MAX_PLAYERS,
  newCode,
  parseCreate,
  parseExtend,
  sprintScore,
  type CreateInput,
  type GitHubEvent,
  type Player,
  type Results,
  type Showdown,
  type SprintScore,
  USERNAME_JOINS_PER_VISITOR,
} from "./logic";
import { showdownStore, type ShowdownStore } from "./store";
import { byNewest, trophiesFrom, type Trophy } from "./trophies";

export class ShowdownError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function requireStore(): ShowdownStore {
  const store = showdownStore();
  if (!store) throw new ShowdownError(503, "Showdowns aren't switched on here yet.");
  return store;
}

/** How long a finished showdown stays on the showdowns page. */
const LISTED_AFTER_END = 7 * 24 * 3600_000;

const ttlFor = (showdown: Pick<Showdown, "endsAt">) => Math.ceil((showdown.endsAt + KEEP_AFTER_END - Date.now()) / 1000);

export async function createShowdown(session: Session, input: CreateInput): Promise<Showdown> {
  const store = requireStore();
  const now = Date.now();
  const parsed = parseCreate(input, now);
  if (!parsed.ok) throw new ShowdownError(400, parsed.error);
  if (parsed.mode === "sprint" && !getConfig().publicToken) throw new ShowdownError(400, "Sprints aren't available on this site.");

  const viewer = await getViewer(session);
  const day = new Date(now).toISOString().slice(0, 10);
  if ((await store.bump(`sd:made:${viewer.login.toLowerCase()}:${day}`, 26 * 3600)) > CREATES_PER_DAY) {
    throw new ShowdownError(429, `You can start ${CREATES_PER_DAY} showdowns a day. Try again tomorrow.`);
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const showdown: Showdown = {
      code: newCode(),
      name: parsed.name,
      mode: parsed.mode,
      createdBy: viewer.login,
      startsAt: now,
      endsAt: parsed.endsAt,
      maxPlayers: MAX_PLAYERS,
      year: new Date(now).getUTCFullYear(),
      visibility: parsed.visibility,
    };
    if (await store.create(showdown, ttlFor(showdown))) {
      await store.index(showdown.code, showdown.endsAt + LISTED_AFTER_END);
      return showdown;
    }
  }
  throw new ShowdownError(500, "Couldn't make a code for the showdown. Try again.");
}

export async function loadShowdown(code: string): Promise<{ showdown: Showdown; players: Player[]; store: ShowdownStore } | null> {
  const store = showdownStore();
  if (!store || !isCode(code)) return null;
  const showdown = await store.get(code);
  if (!showdown) return null;
  return { showdown, players: await store.players(code), store };
}

/** Signed in as yourself, or a typed username (by a visitor, or by the creator adding someone). */
export type JoinAs = { session: Session } | { username: string; visitor: string; addedBy?: string };

/**
 * Joins (or refreshes) a player, with a snapshot of their year taken now.
 *  - Signed in: read with their own sign-in (their GitHub allowance, what they can see), marked ✓.
 *  - By username: the public lookup, open to anyone with the link. It can't replace a ✓ player,
 *    and one visitor can only type a handful of usernames into a showdown.
 */
export async function joinShowdown(code: string, as: JoinAs): Promise<Player> {
  const store = requireStore();
  const showdown = isCode(code) ? await store.get(code) : null;
  if (!showdown) throw new ShowdownError(404, "That showdown doesn't exist, or it has expired.");
  if (Date.now() >= showdown.endsAt) throw new ShowdownError(409, "This showdown has ended.");

  const login = "session" in as ? (await getViewer(as.session)).login : as.username.trim().replace(/^@/, "");
  if (!isValidLogin(login)) throw new ShowdownError(400, "That doesn't look like a GitHub username.");
  const players = await store.players(code);
  const existing = players.find((p) => p.login.toLowerCase() === login.toLowerCase());
  if (isPrivate(showdown)) {
    const actor = "session" in as ? login : (as.addedBy ?? null);
    const allowed = isCreator(showdown, actor) || ("session" in as && existing);
    if (!allowed)
      throw new ShowdownError(403, `This showdown is private: only @${showdown.createdBy} adds players. You can still watch it live.`);
  }
  if (!existing && players.length >= showdown.maxPlayers)
    throw new ShowdownError(409, `This showdown is full (${showdown.maxPlayers} players).`);

  let wrap: Wrap;
  if ("session" in as) {
    wrap = (await getWrap(as.session, null, login, showdown.year)).wrap;
  } else {
    if (existing && isVerified(existing)) throw new ShowdownError(409, `@${existing.login} is already in, signed in with GitHub ✓.`);
    const byCreator = isCreator(showdown, as.addedBy);
    if (!existing && !byCreator && (await store.bump(`sd:${code}:typed:${as.visitor}`, ttlFor(showdown))) > USERNAME_JOINS_PER_VISITOR) {
      throw new ShowdownError(429, `You've added ${USERNAME_JOINS_PER_VISITOR} usernames here. Ask the rest to join themselves.`);
    }
    wrap = await getPublicWrap(login, showdown.year, as.visitor);
  }
  const player = toPlayer(wrap, existing?.joinedAt ?? Date.now(), "session" in as);
  await store.savePlayer(code, player, ttlFor(showdown));
  return player;
}

function toPlayer(wrap: Wrap, joinedAt: number, verified: boolean): Player {
  return {
    login: wrap.user.login,
    name: wrap.user.name,
    avatarUrl: wrap.user.avatarUrl,
    joinedAt,
    verified,
    nickname: { title: wrap.nickname.title, blurb: wrap.nickname.blurb },
    stats: {
      contributions: wrap.totals.contributions,
      longestStreak: wrap.calendar.longestStreak?.days ?? 0,
      activeDays: wrap.calendar.activeDays,
      afterHoursShare: wrap.time.afterHoursShare,
      reviewsForOthers: wrap.reviews.forOthers,
      pullRequestsMerged: wrap.pullRequests.merged,
      privateWork: wrap.restricted > 0,
    },
  };
}

/**
 * The leaderboard, once the showdown has ended: worked out by the first visitor after the end
 * (one at a time, behind a lock) and then kept. Null while someone else is still working it out.
 */
export async function revealResults(showdown: Showdown, players: Player[], store: ShowdownStore): Promise<Results | null> {
  const kept = await store.results(showdown.code);
  if (kept) return kept;
  if (!(await store.lock(showdown.code, 120))) return null;

  let scores: Map<string, SprintScore> | null = null;
  if (showdown.mode === "sprint") {
    scores = new Map();
    const found = await mapLimit(players, 5, async (p) => [p.login.toLowerCase(), await sprintFor(p.login, showdown)] as const);
    for (const [login, score] of found) scores.set(login, score);
  }
  const results = computeResults(showdown, players, scores, Date.now());
  await store.saveResults(showdown.code, results, ttlFor(showdown));
  await store.saveTrophies(trophiesFrom(showdown, results), TROPHY_TTL_SECONDS);
  return results;
}

/** How long a player's trophies are kept: well past the showdown, which goes 30 days after its end. */
const TROPHY_TTL_SECONDS = 365 * 24 * 3600;
const BACKFILLED = "sd:trophies:backfilled:v1";

/**
 * Trophies started being filed at the reveal after some showdowns had already finished. The first
 * time anyone looks, every finished showdown still in the store files its players' trophies too
 * (revealing it first if nobody has opened it since it ended). Safe to repeat.
 */
async function backfillTrophies(store: ShowdownStore): Promise<void> {
  if (await store.isFlagged(BACKFILLED)) return;
  if (!(await store.lock("trophies", 300, "backfill"))) return;
  const now = Date.now();
  for (const code of await store.allCodes()) {
    if (!isCode(code)) continue;
    const showdown = await store.get(code);
    if (!showdown || now < showdown.endsAt) continue;
    const results = (await store.results(code)) ?? (await revealResults(showdown, await store.players(code), store));
    if (results) await store.saveTrophies(trophiesFrom(showdown, results), TROPHY_TTL_SECONDS);
  }
  await store.setFlag(BACKFILLED);
}

/** Everything a player has won, newest showdown first. Null when showdowns are off. */
export async function trophiesOf(login: string): Promise<Trophy[] | null> {
  const store = showdownStore();
  if (!store) return null;
  await backfillTrophies(store);
  return (await store.trophies(login)).sort(byNewest);
}

/** One player's trophy from one finished showdown, for their card. */
export async function trophyIn(code: string, login: string): Promise<Trophy | null> {
  const loaded = await loadShowdown(code);
  if (!loaded) {
    // The showdown has expired; what the player won is kept longer.
    const store = showdownStore();
    if (!store || !isCode(code)) return null;
    return (await store.trophies(login)).find((t) => t.code === code) ?? null;
  }
  if (Date.now() < loaded.showdown.endsAt) return null;
  const results = await revealResults(loaded.showdown, loaded.players, loaded.store);
  if (!results) return null;
  return trophiesFrom(loaded.showdown, results).find((t) => t.login.toLowerCase() === login.toLowerCase()) ?? null;
}

/** How old a running sprint's standings may get: each refresh reads every player's events. */
const LIVE_SPRINT_SECONDS = 180;

/**
 * The standings while the clock runs. A year showdown ranks the snapshots players joined with;
 * a sprint is re-scored from GitHub every few minutes by whichever visit finds it stale, and
 * everyone else sees the last scoring (or join order, the very first time).
 */
export async function liveResults(showdown: Showdown, players: Player[], store: ShowdownStore): Promise<Results> {
  if (showdown.mode === "year") return computeResults(showdown, players, null, Date.now());
  type Live = { at: number; scores: [string, SprintScore][] };
  let live = await store.getJSON<Live>(showdown.code, "live");
  const stale = !live || Date.now() - live.at > LIVE_SPRINT_SECONDS * 1000;
  if (stale && players.length > 0 && (await store.lock(showdown.code, 60, "live-lock"))) {
    const found = await mapLimit(
      players,
      5,
      async (p) => [p.login.toLowerCase(), await sprintFor(p.login, showdown)] as [string, SprintScore],
    );
    live = { at: Date.now(), scores: found };
    await store.setJSON(showdown.code, "live", live, ttlFor(showdown));
  }
  const results = computeResults(showdown, players, new Map(live?.scores ?? []), live?.at ?? Date.now());
  return results;
}

const EVENT_PAGES = 3; // GitHub keeps 300 public events per person at most.

/** A player's sprint from their public events between the start and the end. */
async function sprintFor(login: string, showdown: Showdown): Promise<SprintScore> {
  const { publicToken } = getConfig();
  const events: GitHubEvent[] = [];
  for (let page = 1; page <= EVENT_PAGES; page++) {
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}/events/public?per_page=100&page=${page}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "org-wrapped",
        ...(publicToken ? { Authorization: `bearer ${publicToken}` } : {}),
      },
      cache: "no-store",
    });
    if (!response.ok) break;
    const batch = (await response.json()) as GitHubEvent[];
    events.push(...batch);
    // Newest first: once a page reaches back past the start, the rest is older still.
    if (batch.length < 100 || batch.some((e) => Date.parse(e.created_at) < showdown.startsAt)) break;
  }
  return sprintScore(events, showdown.startsAt, showdown.endsAt);
}

export interface ShowdownSummary {
  code: string;
  name: string;
  mode: Showdown["mode"];
  visibility: "public" | "private";
  createdBy: string;
  endsAt: number;
  players: number;
  maxPlayers: number;
}

/** What the showdowns page lists: running ones (ending soonest first), then the recently finished. */
export async function listShowdowns(): Promise<{ live: ShowdownSummary[]; finished: ShowdownSummary[] } | null> {
  const store = showdownStore();
  if (!store) return null;
  const now = Date.now();
  const all = (await store.summaries(await store.listed(100))).map(({ showdown: s, players }): ShowdownSummary => ({
    code: s.code,
    name: s.name,
    mode: s.mode,
    visibility: isPrivate(s) ? "private" : "public",
    createdBy: s.createdBy,
    endsAt: s.endsAt,
    players,
    maxPlayers: s.maxPlayers,
  }));
  return {
    live: all.filter((s) => s.endsAt > now).sort((a, b) => a.endsAt - b.endsAt),
    finished: all.filter((s) => s.endsAt <= now).sort((a, b) => b.endsAt - a.endsAt),
  };
}

/** The creator gives a running showdown more time. */
export async function extendShowdown(session: Session, code: string, input: { by?: unknown; endsAt?: unknown }): Promise<Showdown> {
  const store = requireStore();
  const showdown = isCode(code) ? await store.get(code) : null;
  if (!showdown) throw new ShowdownError(404, "That showdown doesn't exist, or it has expired.");
  const viewer = await getViewer(session);
  if (!isCreator(showdown, viewer.login)) throw new ShowdownError(403, `Only @${showdown.createdBy} can change the time.`);
  const parsed = parseExtend(showdown, input, Date.now());
  if (!parsed.ok) throw new ShowdownError(400, parsed.error);
  const updated: Showdown = { ...showdown, endsAt: parsed.endsAt };
  await store.update(updated, ttlFor(updated));
  await store.index(updated.code, updated.endsAt + LISTED_AFTER_END);
  return updated;
}
