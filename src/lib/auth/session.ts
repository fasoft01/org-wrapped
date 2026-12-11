import "server-only";
import { cookies } from "next/headers";
import { getConfig } from "../config";
import { seal, unseal, type SessionData } from "./seal";

export const SESSION_COOKIE = "ow_session";
export const STATE_COOKIE = "ow_oauth_state";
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
    if (data) return { ...data, isDevToken: false };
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

export async function setOAuthState(state: string): Promise<void> {
  (await cookies()).set(STATE_COOKIE, state, cookieOptions(60 * 10));
}

/** Reads and clears the OAuth state in one step, so a state can only be used once. */
export async function consumeOAuthState(): Promise<string | null> {
  const store = await cookies();
  const state = store.get(STATE_COOKIE)?.value ?? null;
  store.delete(STATE_COOKIE);
  return state;
}
