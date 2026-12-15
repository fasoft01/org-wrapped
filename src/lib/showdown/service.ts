import "server-only";
import type { Session } from "../auth/session";
import { getConfig } from "../config";
import { getViewer, getWrap } from "../data";
import { mapLimit } from "../github/client";
import type { Wrap } from "../wrap/types";
import {
  computeResults,
  CREATES_PER_DAY,
  isCode,
  KEEP_AFTER_END,
  MAX_PLAYERS,
  newCode,
  parseCreate,
  sprintScore,
  type CreateInput,
  type GitHubEvent,
  type Player,
  type Results,
  type Showdown,
  type SprintScore,
} from "./logic";
import { showdownStore, type ShowdownStore } from "./store";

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
    };
    if (await store.create(showdown, ttlFor(showdown))) return showdown;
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

/**
 * Joins (or refreshes) the signed-in person, with a snapshot of their year taken now with their
 * own sign-in: it uses their GitHub allowance, not the site's, and sees what they can see.
 */
export async function joinShowdown(session: Session, code: string): Promise<Player> {
  const store = requireStore();
  const showdown = isCode(code) ? await store.get(code) : null;
  if (!showdown) throw new ShowdownError(404, "That showdown doesn't exist, or it has expired.");
  if (Date.now() >= showdown.endsAt) throw new ShowdownError(409, "This showdown has ended.");

  const viewer = await getViewer(session);
  const players = await store.players(code);
  const already = players.some((p) => p.login.toLowerCase() === viewer.login.toLowerCase());
  if (!already && players.length >= showdown.maxPlayers)
    throw new ShowdownError(409, `This showdown is full (${showdown.maxPlayers} players).`);

  const { wrap } = await getWrap(session, null, viewer.login, showdown.year);
  const player = toPlayer(
    wrap,
    already ? (players.find((p) => p.login.toLowerCase() === viewer.login.toLowerCase())?.joinedAt ?? Date.now()) : Date.now(),
  );
  await store.savePlayer(code, player, ttlFor(showdown));
  return player;
}

function toPlayer(wrap: Wrap, joinedAt: number): Player {
  return {
    login: wrap.user.login,
    name: wrap.user.name,
    avatarUrl: wrap.user.avatarUrl,
    joinedAt,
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
