import "server-only";
import { cookies } from "next/headers";
import { after } from "next/server";
import { getConfig } from "../config";
import { revokeToken, scheduleRevoke } from "./revoke";
import { issuedByCurrentClient, seal, sessionEnded, unseal, type SessionData } from "./seal";
import { passCookieName, unsealPass, type TeamPass } from "./team-pass";

export const SESSION_COOKIE = "ow_session";
export const STATE_COOKIE = "ow_oauth_state";
/** Where to return after signing in; set with the OAuth state, read once by the callback. */
export const NEXT_COOKIE = "ow_next";
/** Set during a quiet re-sign-in, so a sign-in GitHub keeps rejecting can't loop. */
export const REAUTH_COOKIE = "ow_reauth";
const REAUTH_WINDOW = 120; // seconds
/** How long a sign-in lasts; then its GitHub token is revoked. */
export const SESSION_LENGTH = 60 * 60 * 2;
/**
 * How long the cookie outlives that: when it comes back after the session ended, the site still
 * has the token and revokes it. Still encrypted, and useless to the site once the session is over.
 */
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export interface Session extends SessionData {
  /** True when running on the development GITHUB_TOKEN rather than a real sign-in. */
  isDevToken: boolean;
}

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

/** The signed-in viewer, or null. Reads cookies, so callers render at request time. */
export async function getSession(): Promise<Session | null> {
  // Read the request before the config, so a build without secrets never
  // bakes a config error into a static page.
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  const config = getConfig();
  if (value) {
    const data = await unseal(value, config.sessionSecret);
    if (data && issuedByCurrentClient(data, config.githubClientId, !!config.githubApp)) {
      const app = { clientId: config.githubClientId, clientSecret: config.githubClientSecret };
      if (sessionEnded(data)) {
        // Signed out by time: revoke the token after the response, and treat the visitor as signed out.
        after(() => revokeToken(data.token, app));
      } else {
        // Re-arms the timer after a restart, for sessions still going.
        scheduleRevoke(data.token, data.endsAt!, app);
        return { ...data, isDevToken: false };
      }
    }
  }
  if (config.devToken) {
    return { token: config.devToken, login: "", name: "Development token", avatarUrl: "", access: "org", isDevToken: true };
  }
  return null;
}

export async function startSession(data: Omit<SessionData, "endsAt">): Promise<void> {
  const config = getConfig();
  const store = await cookies();
  // A sign-in replacing another: the old token goes now rather than lingering (unless GitHub handed
  // back the same one).
  await revokeCookieToken(store.get(SESSION_COOKIE)?.value, data.token);
  const endsAt = Math.floor(Date.now() / 1000) + SESSION_LENGTH;
  const value = await seal({ ...data, endsAt }, config.sessionSecret, COOKIE_MAX_AGE);
  store.set(SESSION_COOKIE, value, cookieOptions(COOKIE_MAX_AGE));
  scheduleRevoke(data.token, endsAt, { clientId: config.githubClientId, clientSecret: config.githubClientSecret });
}

/** Signs out: revokes the GitHub token, then drops the cookie. */
export async function endSession(): Promise<void> {
  const store = await cookies();
  await revokeCookieToken(store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
}

/** Revokes the token in a session cookie, if it's one this deployment's app issued (no other app can revoke it). */
async function revokeCookieToken(value: string | undefined, keep?: string): Promise<void> {
  if (!value) return;
  const config = getConfig();
  const data = await unseal(value, config.sessionSecret);
  if (!data || data.token === keep || !issuedByCurrentClient(data, config.githubClientId, !!config.githubApp)) return;
  await revokeToken(data.token, { clientId: config.githubClientId, clientSecret: config.githubClientSecret });
}

export async function setOAuthState(state: string, next: string | null = null, reauth = false): Promise<void> {
  const store = await cookies();
  store.set(STATE_COOKIE, state, cookieOptions(60 * 10));
  if (next) store.set(NEXT_COOKIE, next, cookieOptions(60 * 10));
  else store.delete(NEXT_COOKIE);
  if (reauth) store.set(REAUTH_COOKIE, "1", cookieOptions(REAUTH_WINDOW));
}

/** True right after a quiet re-sign-in: if GitHub still refuses, ask the person instead of retrying. */
export async function recentlyReauthed(): Promise<boolean> {
  return (await cookies()).has(REAUTH_COOKIE);
}

/** Reads and clears the OAuth state in one step, so a state can only be used once. */
export async function consumeOAuthState(): Promise<{ state: string | null; next: string | null }> {
  const store = await cookies();
  const state = store.get(STATE_COOKIE)?.value ?? null;
  const next = store.get(NEXT_COOKIE)?.value ?? null;
  store.delete(STATE_COOKIE);
  store.delete(NEXT_COOKIE);
  return { state, next };
}

/** Keeps a claimed team pass for its organization until the pass itself expires. */
export async function keepTeamPass(pass: TeamPass, value: string): Promise<void> {
  const maxAge = Math.max(0, pass.expiresAt - Math.floor(Date.now() / 1000));
  (await cookies()).set(passCookieName(pass.org), value, cookieOptions(maxAge));
}

/** The team pass kept for `org`, if any is still valid; whose it is gets checked by the caller. */
export async function readTeamPass(org: string): Promise<TeamPass | null> {
  const value = (await cookies()).get(passCookieName(org))?.value;
  return value ? unsealPass(value, getConfig().sessionSecret) : null;
}
