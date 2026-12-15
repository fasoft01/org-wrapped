import "server-only";
import { cookies } from "next/headers";
import { getConfig } from "../config";
import { issuedByCurrentClient, seal, unseal, type SessionData } from "./seal";
import { passCookieName, unsealPass, type TeamPass } from "./team-pass";

export const SESSION_COOKIE = "ow_session";
export const STATE_COOKIE = "ow_oauth_state";
/** Where to return after signing in; set with the OAuth state, read once by the callback. */
export const NEXT_COOKIE = "ow_next";
/** Set during a quiet re-sign-in, so a sign-in GitHub keeps rejecting can't loop. */
export const REAUTH_COOKIE = "ow_reauth";
const REAUTH_WINDOW = 120; // seconds
export const SESSION_MAX_AGE = 60 * 60 * 8; // a working day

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
    if (data && issuedByCurrentClient(data, config.githubClientId, !!config.githubApp)) return { ...data, isDevToken: false };
  }
  if (config.devToken) {
    return { token: config.devToken, login: "", name: "Development token", avatarUrl: "", access: "org", isDevToken: true };
  }
  return null;
}

export async function startSession(data: SessionData): Promise<void> {
  const value = await seal(data, getConfig().sessionSecret, SESSION_MAX_AGE);
  (await cookies()).set(SESSION_COOKIE, value, cookieOptions(SESSION_MAX_AGE));
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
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
