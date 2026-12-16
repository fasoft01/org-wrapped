import "server-only";
import type { Player, Results, Showdown } from "./logic";
import type { Trophy } from "./trophies";

/**
 * Where showdowns live. The site has no database, and players join over hours, so showdowns need
 * a store that survives restarts: Upstash Redis over its REST API (UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN). Without them, development uses memory and production turns
 * showdowns off rather than losing them on the next restart.
 *
 * Keys: sd:<code> (settings), sd:<code>:players (hash of login → player),
 * sd:<code>:results, sd:<code>:lock (one reveal at a time), sd:<code>:live (a running sprint's
 * standings, a few minutes old at most), sd:made:<login>:<day> (creation limit),
 * sd:trophies:<login> (hash of code → what that player won, kept for a year so it outlives the showdown).
 * Every showdown key expires a while after the showdown ends.
 */
export interface ShowdownStore {
  create(showdown: Showdown, ttlSeconds: number): Promise<boolean>;
  get(code: string): Promise<Showdown | null>;
  players(code: string): Promise<Player[]>;
  playerCount(code: string): Promise<number>;
  savePlayer(code: string, player: Player, ttlSeconds: number): Promise<void>;
  results(code: string): Promise<Results | null>;
  saveResults(code: string, results: Results, ttlSeconds: number): Promise<void>;
  /** True if this caller got the lock (nobody else is doing `purpose` for this showdown). */
  lock(code: string, seconds: number, purpose?: string): Promise<boolean>;
  /** Saves changed settings of an existing showdown, keeping its players as long as it. */
  update(showdown: Showdown, ttlSeconds: number): Promise<void>;
  /** Lists a showdown on the showdowns page until `until` (milliseconds). */
  index(code: string, until: number): Promise<void>;
  /** Codes still listed, newest end first; forgets the ones past their `until`. */
  listed(limit: number): Promise<string[]>;
  /** Many showdowns with their player counts, in one round trip. */
  summaries(codes: string[]): Promise<{ showdown: Showdown; players: number }[]>;
  /** A short-lived value kept as JSON: sd:<code>:<name>. */
  getJSON<T>(code: string, name: string): Promise<T | null>;
  setJSON(code: string, name: string, value: unknown, ttlSeconds: number): Promise<void>;
  /** Adds one to a counter that resets after `ttlSeconds`, and returns the new count. */
  bump(key: string, ttlSeconds: number): Promise<number>;
  /** Files each player's trophy from a finished showdown. */
  saveTrophies(trophies: Trophy[], ttlSeconds: number): Promise<void>;
  /** Everything one player has won, any order. */
  trophies(login: string): Promise<Trophy[]>;
  /** Every showdown code still in the store, listed or not. */
  allCodes(): Promise<string[]>;
  /** Sets a flag that never expires; true if it wasn't set before. */
  setFlag(key: string): Promise<boolean>;
  isFlagged(key: string): Promise<boolean>;
}

type Command = (string | number)[];

class UpstashStore implements ShowdownStore {
  constructor(
    private readonly url: string,
    private readonly token: string,
  ) {}

  private async run<T>(commands: Command[]): Promise<T[]> {
    const response = await fetch(`${this.url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Showdown store answered ${response.status}`);
    const body = (await response.json()) as { result?: T; error?: string }[];
    const failed = body.find((r) => r.error);
    if (failed) throw new Error(`Showdown store: ${failed.error}`);
    return body.map((r) => r.result as T);
  }

  async create(s: Showdown, ttl: number) {
    const [result] = await this.run<string | null>([["SET", `sd:${s.code}`, JSON.stringify(s), "NX", "EX", ttl]]);
    return result === "OK";
  }
  async update(s: Showdown, ttl: number) {
    await this.run([
      ["SET", `sd:${s.code}`, JSON.stringify(s), "XX", "EX", ttl],
      ["EXPIRE", `sd:${s.code}:players`, ttl],
    ]);
  }
  async get(code: string) {
    const [raw] = await this.run<string | null>([["GET", `sd:${code}`]]);
    return raw ? (JSON.parse(raw) as Showdown) : null;
  }
  async players(code: string) {
    const [values] = await this.run<string[]>([["HVALS", `sd:${code}:players`]]);
    return (values ?? []).map((v) => JSON.parse(v) as Player);
  }
  async playerCount(code: string) {
    const [count] = await this.run<number>([["HLEN", `sd:${code}:players`]]);
    return count ?? 0;
  }
  async savePlayer(code: string, p: Player, ttl: number) {
    const key = `sd:${code}:players`;
    await this.run([
      ["HSET", key, p.login.toLowerCase(), JSON.stringify(p)],
      ["EXPIRE", key, ttl],
    ]);
  }
  async results(code: string) {
    const [raw] = await this.run<string | null>([["GET", `sd:${code}:results`]]);
    return raw ? (JSON.parse(raw) as Results) : null;
  }
  async saveResults(code: string, r: Results, ttl: number) {
    await this.run([["SET", `sd:${code}:results`, JSON.stringify(r), "EX", ttl]]);
  }
  async lock(code: string, seconds: number, purpose = "lock") {
    const [result] = await this.run<string | null>([["SET", `sd:${code}:${purpose}`, "1", "NX", "EX", seconds]]);
    return result === "OK";
  }
  async index(code: string, until: number) {
    await this.run([["ZADD", "sd:index", until, code]]);
  }
  async listed(limit: number) {
    const [, codes] = await this.run<string[] | number>([
      ["ZREMRANGEBYSCORE", "sd:index", "-inf", Date.now()],
      ["ZRANGE", "sd:index", "+inf", "-inf", "BYSCORE", "REV", "LIMIT", 0, limit],
    ]);
    return (codes as string[]) ?? [];
  }
  async summaries(codes: string[]) {
    if (codes.length === 0) return [];
    const results = await this.run<string | number | null>(
      codes.flatMap(
        (c) =>
          [
            ["GET", `sd:${c}`],
            ["HLEN", `sd:${c}:players`],
          ] as Command[],
      ),
    );
    const out: { showdown: Showdown; players: number }[] = [];
    for (let i = 0; i < codes.length; i++) {
      const raw = results[i * 2];
      if (typeof raw === "string") out.push({ showdown: JSON.parse(raw) as Showdown, players: Number(results[i * 2 + 1] ?? 0) });
    }
    return out;
  }
  async getJSON<T>(code: string, name: string) {
    const [raw] = await this.run<string | null>([["GET", `sd:${code}:${name}`]]);
    return raw ? (JSON.parse(raw) as T) : null;
  }
  async setJSON(code: string, name: string, value: unknown, ttl: number) {
    await this.run([["SET", `sd:${code}:${name}`, JSON.stringify(value), "EX", ttl]]);
  }
  async bump(key: string, ttl: number) {
    const [count] = await this.run<number>([
      ["INCR", key],
      ["EXPIRE", key, ttl, "NX"],
    ]);
    return count;
  }
  async saveTrophies(trophies: Trophy[], ttl: number) {
    if (trophies.length === 0) return;
    await this.run(
      trophies.flatMap((t): Command[] => {
        const key = `sd:trophies:${t.login.toLowerCase()}`;
        return [
          ["HSET", key, t.code, JSON.stringify(t)],
          ["EXPIRE", key, ttl],
        ];
      }),
    );
  }
  async trophies(login: string) {
    const [values] = await this.run<string[]>([["HVALS", `sd:trophies:${login.toLowerCase()}`]]);
    return (values ?? []).map((v) => JSON.parse(v) as Trophy);
  }
  async allCodes() {
    const codes = new Set<string>();
    let cursor = "0";
    // Settings keys are sd:<6-character code>; every other key is longer.
    do {
      const [page] = await this.run<[string, string[]]>([["SCAN", cursor, "MATCH", "sd:??????", "COUNT", 1000]]);
      cursor = String(page?.[0] ?? "0");
      for (const key of page?.[1] ?? []) codes.add(key.slice(3));
    } while (cursor !== "0");
    return [...codes];
  }
  async setFlag(key: string) {
    const [result] = await this.run<string | null>([["SET", key, "1", "NX"]]);
    return result === "OK";
  }
  async isFlagged(key: string) {
    const [result] = await this.run<number>([["EXISTS", key]]);
    return result === 1;
  }
}

/** For development: same behaviour, gone on restart. */
class MemoryStore implements ShowdownStore {
  private values = new Map<string, { value: unknown; expires: number }>();

  private read<T>(key: string): T | undefined {
    const hit = this.values.get(key);
    if (!hit) return undefined;
    if (hit.expires <= Date.now()) {
      this.values.delete(key);
      return undefined;
    }
    return hit.value as T;
  }
  private write(key: string, value: unknown, ttl: number) {
    this.values.set(key, { value, expires: Date.now() + ttl * 1000 });
  }

  async create(s: Showdown, ttl: number) {
    if (this.read(`sd:${s.code}`)) return false;
    this.write(`sd:${s.code}`, s, ttl);
    return true;
  }
  async update(s: Showdown, ttl: number) {
    if (!this.read(`sd:${s.code}`)) return;
    this.write(`sd:${s.code}`, s, ttl);
    const players = this.read(`sd:${s.code}:players`);
    if (players) this.write(`sd:${s.code}:players`, players, ttl);
  }
  async get(code: string) {
    return this.read<Showdown>(`sd:${code}`) ?? null;
  }
  async players(code: string) {
    return [...(this.read<Map<string, Player>>(`sd:${code}:players`)?.values() ?? [])];
  }
  async playerCount(code: string) {
    return this.read<Map<string, Player>>(`sd:${code}:players`)?.size ?? 0;
  }
  async savePlayer(code: string, p: Player, ttl: number) {
    const players = this.read<Map<string, Player>>(`sd:${code}:players`) ?? new Map<string, Player>();
    players.set(p.login.toLowerCase(), p);
    this.write(`sd:${code}:players`, players, ttl);
  }
  async results(code: string) {
    return this.read<Results>(`sd:${code}:results`) ?? null;
  }
  async saveResults(code: string, r: Results, ttl: number) {
    this.write(`sd:${code}:results`, r, ttl);
  }
  async lock(code: string, seconds: number, purpose = "lock") {
    if (this.read(`sd:${code}:${purpose}`)) return false;
    this.write(`sd:${code}:${purpose}`, true, seconds);
    return true;
  }
  private listing = new Map<string, number>();
  async index(code: string, until: number) {
    this.listing.set(code, until);
  }
  async listed(limit: number) {
    const now = Date.now();
    for (const [code, until] of this.listing) if (until <= now) this.listing.delete(code);
    return [...this.listing.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([code]) => code);
  }
  async summaries(codes: string[]) {
    const out: { showdown: Showdown; players: number }[] = [];
    for (const code of codes) {
      const showdown = await this.get(code);
      if (showdown) out.push({ showdown, players: await this.playerCount(code) });
    }
    return out;
  }
  async getJSON<T>(code: string, name: string) {
    return this.read<T>(`sd:${code}:${name}`) ?? null;
  }
  async setJSON(code: string, name: string, value: unknown, ttl: number) {
    this.write(`sd:${code}:${name}`, value, ttl);
  }
  async bump(key: string, ttl: number) {
    const count = (this.read<number>(key) ?? 0) + 1;
    const existing = this.values.get(key);
    this.values.set(key, { value: count, expires: existing && existing.expires > Date.now() ? existing.expires : Date.now() + ttl * 1000 });
    return count;
  }
  async saveTrophies(trophies: Trophy[], ttl: number) {
    for (const t of trophies) {
      const key = `sd:trophies:${t.login.toLowerCase()}`;
      const kept = this.read<Map<string, Trophy>>(key) ?? new Map<string, Trophy>();
      kept.set(t.code, t);
      this.write(key, kept, ttl);
    }
  }
  async trophies(login: string) {
    return [...(this.read<Map<string, Trophy>>(`sd:trophies:${login.toLowerCase()}`)?.values() ?? [])];
  }
  async allCodes() {
    return [...this.values.keys()].filter((k) => /^sd:[A-Z0-9]{6}$/.test(k) && this.read(k)).map((k) => k.slice(3));
  }
  async setFlag(key: string) {
    if (this.read(key)) return false;
    this.write(key, true, 10 * 365 * 24 * 3600);
    return true;
  }
  async isFlagged(key: string) {
    return Boolean(this.read(key));
  }
}

let store: ShowdownStore | null | undefined;

/** The store, or null when showdowns are off (production without Upstash). Read at runtime. */
export function showdownStore(): ShowdownStore | null {
  if (store !== undefined) return store;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) store = new UpstashStore(url, token);
  else store = process.env.NODE_ENV === "production" ? null : new MemoryStore();
  return store;
}
