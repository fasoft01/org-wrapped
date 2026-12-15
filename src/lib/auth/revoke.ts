import "server-only";
import { createHash } from "node:crypto";

/**
 * Revoking sign-in tokens when a session ends. A GitHub OAuth app's tokens never expire on their own
 * (GitLab's lapse after two hours, but are revoked the same way, so a sign-out is a sign-out),
 * and the site keeps no database, so this works from what it has:
 *  - signing out revokes the token straight away;
 *  - a session that ended is revoked the next time its cookie comes back;
 *  - while the server stays up, a timer revokes each session's token the moment it ends.
 * A token whose owner never returns while the server slept stays live at GitHub until GitHub
 * drops it (a year unused) or its owner revokes it in their settings.
 */

export interface AppCredentials {
  clientId: string;
  clientSecret: string;
  /** Set for a GitLab application: the GitLab instance that issued the token. Otherwise GitHub. */
  gitlabUrl?: string;
}

/** Tokens already revoked, by hash: no second call for a cookie seen again. Bounded. */
const revoked = new Map<string, true>();
const MAX_REMEMBERED = 5000;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** setTimeout's ceiling (~24.8 days); sessions are far shorter. */
const MAX_DELAY = 2 ** 31 - 1;

const keyOf = (token: string) => createHash("sha256").update(token).digest("base64url");

export async function revokeToken(token: string, app: AppCredentials): Promise<void> {
  const key = keyOf(token);
  clearTimeout(timers.get(key));
  timers.delete(key);
  if (revoked.has(key) || !app.clientId || !app.clientSecret) return;
  remember(key);

  if (app.gitlabUrl) return revokeGitLabToken(token, app, key);
  try {
    const response = await fetch(`https://api.github.com/applications/${encodeURIComponent(app.clientId)}/token`, {
      method: "DELETE",
      headers: {
        Authorization: `Basic ${Buffer.from(`${app.clientId}:${app.clientSecret}`).toString("base64")}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "org-wrapped",
      },
      body: JSON.stringify({ access_token: token }),
      cache: "no-store",
    });
    // 204: revoked. 404: GitHub had already dropped it. Anything else: try again next time.
    if (response.status !== 204 && response.status !== 404) {
      revoked.delete(key);
      console.warn(`sign-out: GitHub didn't revoke a token (status ${response.status})`);
    }
  } catch (error) {
    revoked.delete(key);
    console.warn("sign-out: couldn't reach GitHub to revoke a token", (error as Error).message);
  }
}

/** GitLab answers 200 whether or not it still knew the token: either way it is gone. */
async function revokeGitLabToken(token: string, app: AppCredentials, key: string): Promise<void> {
  try {
    const response = await fetch(`${app.gitlabUrl}/oauth/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "org-wrapped" },
      body: new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, token }),
      cache: "no-store",
    });
    if (!response.ok) {
      revoked.delete(key);
      console.warn(`sign-out: GitLab didn't revoke a token (status ${response.status})`);
    }
  } catch (error) {
    revoked.delete(key);
    console.warn("sign-out: couldn't reach GitLab to revoke a token", (error as Error).message);
  }
}

/** Revokes `token` at `endsAt` (unix seconds), if the server is still up then. Safe to call on every request. */
export function scheduleRevoke(token: string, endsAt: number, app: AppCredentials): void {
  const key = keyOf(token);
  if (timers.has(key) || revoked.has(key)) return;
  const delay = Math.min(MAX_DELAY, Math.max(0, endsAt * 1000 - Date.now()));
  const timer = setTimeout(() => void revokeToken(token, app), delay);
  timer.unref?.();
  timers.set(key, timer);
}

function remember(key: string) {
  revoked.set(key, true);
  if (revoked.size > MAX_REMEMBERED) revoked.delete(revoked.keys().next().value!);
}
