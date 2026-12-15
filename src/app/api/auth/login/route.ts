import { connection, NextResponse, type NextRequest } from "next/server";
import { randomState } from "@/lib/auth/seal";
import { safeNext } from "@/lib/auth/return-to";
import { endSession, lastProvider, setOAuthState } from "@/lib/auth/session";
import { ConfigError, getConfig, type AppConfig } from "@/lib/config";
import { parseProvider, type Provider } from "@/lib/provider";

/**
 * Two ways in:
 *  - `?mode=personal` asks for read:user only. Enough for anyone's own wrap
 *    from public activity; no access to code at all.
 *  - the default also asks for read:org (organizations and members) and repo
 *    (private repository history; GitHub OAuth apps have no read-only variant).
 * The token is only ever used for GraphQL reads. See SECURITY.md.
 *
 * GitLab (`?provider=gitlab`) always asks for read_user and read_api: both read-only, so there is
 * no personal/organization split to make.
 */
const SCOPES = {
  personal: ["read:user"],
  org: ["read:user", "read:org", "repo"],
};
const GITLAB_SCOPES = ["read_user", "read_api"];

/**
 * Which provider to sign in with: the one asked for, else the one this browser last used (so a
 * quiet re-sign-in, or "sign in to see this page", goes back to the same place), else GitHub.
 */
async function chooseProvider(asked: string | null, config: AppConfig): Promise<Provider | "unavailable"> {
  const provider = parseProvider(asked) ?? (await lastProvider()) ?? "github";
  if (provider === "gitlab" && !config.gitlab) return asked ? "unavailable" : "github";
  return provider;
}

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
  const origin = config.baseUrl ?? request.nextUrl.origin;
  const provider = await chooseProvider(request.nextUrl.searchParams.get("provider"), config);
  if (provider === "unavailable") return NextResponse.redirect(new URL("/?error=gitlab-off", origin));
  const mode = request.nextUrl.searchParams.get("mode") === "personal" ? "personal" : "org";
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const reauth = request.nextUrl.searchParams.get("reauth") === "1";
  // A re-sign-in replaces a session GitHub (or GitLab) no longer accepts: drop it first.
  if (reauth) await endSession();
  const state = randomState();
  await setOAuthState(state, provider, next, reauth);

  if (provider === "gitlab") {
    const authorize = new URL(`${config.gitlab!.url}/oauth/authorize`);
    authorize.searchParams.set("client_id", config.gitlab!.clientId);
    authorize.searchParams.set("redirect_uri", `${origin}/api/auth/callback`);
    authorize.searchParams.set("response_type", "code");
    authorize.searchParams.set("scope", GITLAB_SCOPES.join(" "));
    authorize.searchParams.set("state", state);
    return NextResponse.redirect(authorize);
  }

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
