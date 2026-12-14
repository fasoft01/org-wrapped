import { connection, NextResponse, type NextRequest } from "next/server";
import { randomState } from "@/lib/auth/seal";
import { safeNext } from "@/lib/auth/return-to";
import { endSession, setOAuthState } from "@/lib/auth/session";
import { ConfigError, getConfig } from "@/lib/config";

/**
 * Two ways in:
 *  - `?mode=personal` asks for read:user only. Enough for anyone's own wrap
 *    from public activity; no access to code at all.
 *  - the default also asks for read:org (organizations and members) and repo
 *    (private repository history; GitHub OAuth apps have no read-only variant).
 * The token is only ever used for GraphQL reads. See SECURITY.md.
 */
const SCOPES = {
  personal: ["read:user"],
  org: ["read:user", "read:org", "repo"],
};

export async function GET(request: NextRequest) {
  await connection();
  let config;
  try {
    config = getConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      // Sign-in isn't configured here; the home page says what's missing. APP_URL may still be set,
      // and behind a reverse proxy the request's own origin is the container's address.
      return NextResponse.redirect(new URL("/?error=setup", process.env.APP_URL || request.nextUrl.origin));
    }
    throw error;
  }
  const mode = request.nextUrl.searchParams.get("mode") === "personal" ? "personal" : "org";
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const reauth = request.nextUrl.searchParams.get("reauth") === "1";
  // A re-sign-in replaces a session GitHub no longer accepts: drop it first.
  if (reauth) await endSession();
  const state = randomState();
  await setOAuthState(state, next, reauth);

  const origin = config.baseUrl ?? request.nextUrl.origin;
  const authorize = new URL("https://github.com/login/oauth/authorize");
  authorize.searchParams.set("client_id", config.githubClientId);
  authorize.searchParams.set("redirect_uri", `${origin}/api/auth/callback`);
  // A GitHub App's permissions are fixed in its settings (read-only); only an OAuth app asks for scopes.
  if (!config.githubApp) authorize.searchParams.set("scope", SCOPES[mode].join(" "));
  authorize.searchParams.set("state", state);
  // `?switch=1`: GitHub shows its account picker instead of reusing the browser's current account,
  // so someone with a personal and a work account can choose.
  if (request.nextUrl.searchParams.get("switch") === "1") authorize.searchParams.set("prompt", "select_account");
  return NextResponse.redirect(authorize);
}
