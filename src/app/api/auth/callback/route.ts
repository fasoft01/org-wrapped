import { connection, NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/return-to";
import { consumeOAuthState, startSession } from "@/lib/auth/session";
import { ConfigError, getConfig, type GitLabConfig } from "@/lib/config";
import { forgetSignInLists } from "@/lib/data";
import { fetchViewer } from "@/lib/github/fetchers";
import { fetchViewer as fetchGitLabViewer } from "@/lib/gitlab/fetchers";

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
  const fail = (reason: string) => NextResponse.redirect(new URL(`/?error=${encodeURIComponent(reason)}`, origin));

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  // Back from installing the GitHub App (or changing its repositories): GitHub sends a code but no
  // state we issued, so it can't be trusted as a sign-in. Start a real one; GitHub approves it
  // without a prompt, and the fresh token sees the new installation.
  if (!state && request.nextUrl.searchParams.get("setup_action")) {
    return NextResponse.redirect(new URL("/api/auth/login", origin));
  }
  const { state: expected, next, provider } = await consumeOAuthState();
  if (request.nextUrl.searchParams.get("error")) return fail("denied");
  if (!code || !state || !expected || state !== expected) return fail("state");

  if (provider === "gitlab") {
    if (!config.gitlab) return fail("gitlab-off");
    return gitlabSignIn(config.gitlab, code, origin, next, fail);
  }

  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: config.githubClientId,
      client_secret: config.githubClientSecret,
      code,
      redirect_uri: `${origin}/api/auth/callback`,
    }),
    cache: "no-store",
  });
  const body = (await response.json().catch(() => null)) as { access_token?: string; scope?: string } | null;
  if (!response.ok || !body?.access_token) return fail("exchange");

  const viewer = await fetchViewer(body.access_token).catch(() => null);
  if (!viewer) return fail("profile");

  // Trust what GitHub actually granted, not what was asked for: people can untick scopes.
  const granted = (body.scope ?? "").split(/[\s,]+/);
  // A GitHub App has no scopes: it reaches whatever organizations installed it, so every sign-in is "org".
  const access = config.githubApp || (granted.includes("repo") && granted.includes("read:org")) ? "org" : "personal";

  await startSession({
    token: body.access_token,
    login: viewer.login,
    name: viewer.name,
    avatarUrl: viewer.avatarUrl,
    access,
    provider: "github",
    clientId: config.githubClientId,
  });
  forgetSignInLists(viewer.login);
  return NextResponse.redirect(new URL(safeNext(next) ?? (access === "personal" ? "/me" : "/"), origin));
}

/** GitLab's half: its scopes are read-only, so every GitLab sign-in has organization (group) access. */
async function gitlabSignIn(
  gitlab: GitLabConfig,
  code: string,
  origin: string,
  next: string | null,
  fail: (reason: string) => NextResponse,
): Promise<NextResponse> {
  const response = await fetch(`${gitlab.url}/oauth/token`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: gitlab.clientId,
      client_secret: gitlab.clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: `${origin}/api/auth/callback`,
    }),
    cache: "no-store",
  }).catch(() => null);
  const body = (await response?.json().catch(() => null)) as { access_token?: string } | null;
  if (!response?.ok || !body?.access_token) return fail("exchange");

  const viewer = await fetchGitLabViewer(body.access_token).catch(() => null);
  if (!viewer) return fail("profile");

  await startSession({
    token: body.access_token,
    login: viewer.login,
    name: viewer.name,
    avatarUrl: viewer.avatarUrl,
    access: "org",
    provider: "gitlab",
    clientId: gitlab.clientId,
  });
  forgetSignInLists(viewer.login, "gitlab");
  return NextResponse.redirect(new URL(safeNext(next) ?? "/", origin));
}
