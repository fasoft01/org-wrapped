import "server-only";
import { proxiedAvatar } from "../avatar";
import { getConfig } from "../config";
import { GitHubError } from "../github/client";

/**
 * Talks to GitLab (gitlab.com or the self-hosted GITLAB_URL) with the signed-in person's token.
 * Mostly the REST API; GraphQL only where REST can't say it in one call (merge request line counts,
 * many projects at once). Failures become GitHubError with provider "gitlab", so pages explain them
 * the same way as GitHub's.
 */

export function gitlabBase(): string {
  const { gitlab } = getConfig();
  if (!gitlab) throw new GitHubError("unknown", "GitLab sign-in isn't set up on this deployment.", undefined, "gitlab");
  return gitlab.url;
}

type Params = Record<string, string | number | boolean | undefined>;

/** GitLab's gateway answers worth another try. */
const TRANSIENT = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [400, 1200];

async function send(url: string, init: RequestInit): Promise<Response> {
  let response = await fetch(url, init);
  for (const delay of RETRY_DELAYS_MS) {
    if (!TRANSIENT.has(response.status)) break;
    await new Promise((resolve) => setTimeout(resolve, delay));
    response = await fetch(url, init);
  }
  return response;
}

/** Turns a refusal into the error the pages know; returns for 2xx. 404 is the caller's to read. */
function check(response: Response): void {
  if (response.ok || response.status === 404) return;
  if (response.status === 401) throw new GitHubError("unauthorized", "Your GitLab session expired. Sign in again.", undefined, "gitlab");
  if (response.status === 429) {
    const reset = Number(response.headers.get("ratelimit-reset"));
    throw new GitHubError("rate-limited", "GitLab's API rate limit was reached.", reset ? new Date(reset * 1000) : undefined, "gitlab");
  }
  if (response.status === 403) throw new GitHubError("forbidden", "GitLab refused the request.", undefined, "gitlab");
  throw new GitHubError("unknown", `GitLab returned ${response.status}.`, undefined, "gitlab");
}

function headers(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": "org-wrapped" };
}

export function restUrl(path: string, params: Params = {}): string {
  const url = new URL(`${gitlabBase()}/api/v4${path}`);
  for (const [key, value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(key, String(value));
  return url.toString();
}

/**
 * A user's public contribution calendar (date → count), as on their profile: the last year, and
 * with their private contributions counted (no details) if they allow it. A page, not the API,
 * so no token is sent. Null when GitLab won't show it (a private profile, or an unknown user).
 */
export async function contributionCalendar(username: string): Promise<Record<string, number> | null> {
  const response = await send(`${gitlabBase()}/users/${encodeURIComponent(username)}/calendar.json`, {
    headers: { Accept: "application/json", "User-Agent": "org-wrapped" },
    cache: "no-store",
  });
  if (!response.ok) return null;
  const body = (await response.json().catch(() => null)) as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const days: Record<string, number> = {};
  for (const [date, count] of Object.entries(body))
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isInteger(count) && (count as number) > 0) days[date] = count as number;
  return days;
}

/** One REST call. Null when GitLab says 404: it can't be seen (or doesn't exist) with this token. */
export async function rest<T>(token: string, path: string, params: Params = {}): Promise<T | null> {
  const response = await send(restUrl(path, params), { headers: headers(token), cache: "no-store" });
  check(response);
  if (response.status === 404) return null;
  return (await response.json()) as T;
}

/**
 * Every page of a list, up to `maxPages` of 100. `truncated` when GitLab had more. Pages are read
 * one after another: GitLab leaves out the total for big lists, so the next page is "until empty".
 */
export async function restAll<T>(
  token: string,
  path: string,
  params: Params = {},
  maxPages = 10,
): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const response = await send(restUrl(path, { ...params, per_page: 100, page }), { headers: headers(token), cache: "no-store" });
    check(response);
    if (response.status === 404) return { items, truncated: false };
    const batch = (await response.json()) as T[];
    items.push(...batch);
    const next = response.headers.get("x-next-page");
    if (batch.length < 100 || next === "") return { items, truncated: false };
  }
  return { items, truncated: true };
}

/** How many items a list holds, from GitLab's X-Total header (one item fetched). */
export async function restCount(token: string, path: string, params: Params = {}): Promise<number> {
  const response = await send(restUrl(path, { ...params, per_page: 1, page: 1 }), { headers: headers(token), cache: "no-store" });
  check(response);
  if (response.status === 404) return 0;
  const total = Number(response.headers.get("x-total"));
  if (Number.isFinite(total) && response.headers.has("x-total")) return total;
  // Past 10,000 items GitLab stops counting: say "at least" what one page shows.
  return ((await response.json()) as unknown[]).length;
}

interface GraphQLBody<T> {
  data?: T;
  errors?: { message: string }[];
}

/** A GraphQL query. Partial answers are kept; nothing at all is an error. */
export async function gql<T>(token: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const response = await send(`${gitlabBase()}/api/graphql`, {
    method: "POST",
    headers: { ...headers(token), "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  check(response);
  const body = (await response.json()) as GraphQLBody<T>;
  if (!body.data) throw new GitHubError("unknown", body.errors?.[0]?.message ?? "GitLab didn't answer the query.", undefined, "gitlab");
  return body.data;
}

/**
 * GitLab avatars, served through this site: the Content-Security-Policy only lets the browser load
 * images from here and GitHub. Relative upload paths (self-hosted GitLab) become absolute first.
 */
export function avatarVia(url: string | null | undefined): string {
  if (!url) return "";
  return proxiedAvatar(url.startsWith("/") ? `${gitlabBase()}${url}` : url);
}
