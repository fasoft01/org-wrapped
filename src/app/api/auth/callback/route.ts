import { connection, NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/return-to";
import { consumeOAuthState, startSession } from "@/lib/auth/session";
import { ConfigError, getConfig } from "@/lib/config";
import { fetchViewer } from "@/lib/github/fetchers";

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
  const { state: expected, next } = await consumeOAuthState();
  if (request.nextUrl.searchParams.get("error")) return fail("denied");
  if (!code || !state || !expected || state !== expected) return fail("state");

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

  await startSession({ token: body.access_token, login: viewer.login, name: viewer.name, avatarUrl: viewer.avatarUrl, access });
  return NextResponse.redirect(new URL(safeNext(next) ?? (access === "personal" ? "/me" : "/"), origin));
}
