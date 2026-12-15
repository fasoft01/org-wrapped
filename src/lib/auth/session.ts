import "server-only";
import { cookies } from "next/headers";
import { after } from "next/server";
import { getConfig, type AppConfig } from "../config";
import { parseProvider, type Provider } from "../provider";
import { revokeToken, scheduleRevoke, type AppCredentials } from "./revoke";
import { issuedByCurrentClient, providerOf, seal, sessionEnded, unseal, type SessionData } from "./seal";
import { passCookieName, unsealPass, type TeamPass } from "./team-pass";

export const SESSION_COOKIE = "ow_session";
export const STATE_COOKIE = "ow_oauth_state";
/** Where to return after signing in; set with the OAuth state, read once by the callback. */
export const NEXT_COOKIE = "ow_next";
/** Which provider the pending sign-in went to; set with the OAuth state, read once by the callback. */
export const PROVIDER_COOKIE = "ow_oauth_provider";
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
  /** Where the token comes from, resolved: GitHub for cookies that don't say. */
  provider: Provider;
  /** True when running on the development GITHUB_TOKEN rather than a real sign-in. */
  isDevToken: boolean;
}

/**
 * The OAuth application this deployment signs in with for `provider`, or null when that provider
 * isn't set up here (a GitLab cookie on a deployment that has since turned GitLab off).
 */
export function appFor(provider: Provider, config: AppConfig = getConfig()): AppCredentials | null {
  if (provider === "gitlab") {
    const { gitlab } = config;
    return gitlab && { clientId: gitlab.clientId, clientSecret: gitlab.clientSecret, gitlabUrl: gitlab.url };
  }
  return { clientId: config.githubClientId, clientSecret: config.githubClientSecret };
}

/** Whether a cookie's token came from the application this deployment uses for its provider now. */
function currentApp(data: SessionData, config: AppConfig): AppCredentials | null {
  const provider = providerOf(data);
  const app = appFor(provider, config);
  if (!app) return null;
  // Only a GitHub sign-in can come from a GitHub App; GitLab always uses an OAuth application.
  const isGitHubApp = provider === "github" && !!config.githubApp;
  return issuedByCurrentClient(data, app.clientId, isGitHubApp) ? app : null;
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
    const app = data && currentApp(data, config);
    if (data && app) {
      if (sessionEnded(data)) {
        // Signed out by time: revoke the token after the response, and treat the visitor as signed out.
        after(() => revokeToken(data.token, app));
      } else {
        // Re-arms the timer after a restart, for sessions still going.
        scheduleRevoke(data.token, data.endsAt!, app);
        return { ...data, provider: providerOf(data), isDevToken: false };
      }
    }
  }
  if (config.devToken) {
    return {
      token: config.devToken,
      login: "",
      name: "Development token",
      avatarUrl: "",
      access: "org",
      provider: "github",
      isDevToken: true,
    };
  }
  return null;
}

/**
 * The session, only when it's a GitHub one. For the features built on public GitHub usernames
 * (showdowns): a GitLab username must never stand in for the GitHub account of the same name.
 */
export async function getGitHubSession(): Promise<Session | null> {
  const session = await getSession();
  return session?.provider === "github" ? session : null;
}

/**
 * The provider of the last sign-in on this browser, even one that has ended: a quiet re-sign-in
 * goes back to the same place. Null when there's no readable cookie.
 */
export async function lastProvider(): Promise<Provider | null> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  const data = value ? await unseal(value, getConfig().sessionSecret) : null;
  return data ? providerOf(data) : null;
}

export async function startSession(data: Omit<SessionData, "endsAt"> & { provider: Provider }): Promise<void> {
  const config = getConfig();
  const app = appFor(data.provider, config);
  if (!app) throw new Error(`Sign-in with ${data.provider} isn't set up on this deployment.`);
  const store = await cookies();
  // A sign-in replacing another: the old token goes now rather than lingering (unless GitHub handed
  // back the same one).
  await revokeCookieToken(store.get(SESSION_COOKIE)?.value, data.token);
  const endsAt = Math.floor(Date.now() / 1000) + SESSION_LENGTH;
  const value = await seal({ ...data, endsAt }, config.sessionSecret, COOKIE_MAX_AGE);
  store.set(SESSION_COOKIE, value, cookieOptions(COOKIE_MAX_AGE));
  scheduleRevoke(data.token, endsAt, app);
}

/** Signs out: revokes the token at GitHub or GitLab, then drops the cookie. */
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
  const app = data && currentApp(data, config);
  if (!data || !app || data.token === keep) return;
  await revokeToken(data.token, app);
}

export async function setOAuthState(state: string, provider: Provider, next: string | null = null, reauth = false): Promise<void> {
  const store = await cookies();
  store.set(STATE_COOKIE, state, cookieOptions(60 * 10));
  store.set(PROVIDER_COOKIE, provider, cookieOptions(60 * 10));
  if (next) store.set(NEXT_COOKIE, next, cookieOptions(60 * 10));
  else store.delete(NEXT_COOKIE);
  if (reauth) store.set(REAUTH_COOKIE, "1", cookieOptions(REAUTH_WINDOW));
}

/** True right after a quiet re-sign-in: if GitHub still refuses, ask the person instead of retrying. */
export async function recentlyReauthed(): Promise<boolean> {
  return (await cookies()).has(REAUTH_COOKIE);
}

/** Reads and clears the OAuth state in one step, so a state can only be used once. */
export async function consumeOAuthState(): Promise<{ state: string | null; next: string | null; provider: Provider }> {
  const store = await cookies();
  const state = store.get(STATE_COOKIE)?.value ?? null;
  const next = store.get(NEXT_COOKIE)?.value ?? null;
  const provider = parseProvider(store.get(PROVIDER_COOKIE)?.value) ?? "github";
  store.delete(STATE_COOKIE);
  store.delete(NEXT_COOKIE);
  store.delete(PROVIDER_COOKIE);
  return { state, next, provider };
}

/** Keeps a claimed team pass for its organization until the pass itself expires. */
export async function keepTeamPass(pass: TeamPass, value: string): Promise<void> {
  const maxAge = Math.max(0, pass.expiresAt - Math.floor(Date.now() / 1000));
  (await cookies()).set(passCookieName(pass.org, providerOf(pass)), value, cookieOptions(maxAge));
}

/** The team pass kept for `org`, if any is still valid; whose it is gets checked by the caller. */
export async function readTeamPass(org: string, provider: Provider = "github"): Promise<TeamPass | null> {
  const value = (await cookies()).get(passCookieName(org, provider))?.value;
  return value ? unsealPass(value, getConfig().sessionSecret) : null;
}
