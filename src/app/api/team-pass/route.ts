import { connection, NextResponse, type NextRequest } from "next/server";
import { getSession, keepTeamPass } from "@/lib/auth/session";
import { PASS_DAYS, sealPass, unsealPass, type PassDays } from "@/lib/auth/team-pass";
import { getConfig } from "@/lib/config";
import { AccessError, getOrgAccess } from "@/lib/data";
import { GitHubError } from "@/lib/github/client";
import { isValidName } from "@/lib/github/validate";
import { providerName } from "@/lib/provider";

const DAY = 24 * 60 * 60;

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/**
 * An org owner creates a share link for one member. Session cookies are SameSite=Lax,
 * so another site can't post here as the owner; the owner check runs on every call.
 */
export async function POST(request: NextRequest) {
  await connection();
  const session = await getSession();
  if (!session) return fail(401, "Sign in again to share the dashboard.");

  const body = (await request.json().catch(() => null)) as { org?: unknown; to?: unknown; days?: unknown } | null;
  const org = typeof body?.org === "string" ? body.org : "";
  const to = typeof body?.to === "string" ? body.to.trim().replace(/^@/, "") : "";
  const days = PASS_DAYS.includes(body?.days as PassDays) ? (body!.days as PassDays) : null;
  if (!isValidName(org, session.provider, "org") || !days)
    return fail(400, "That request didn't look right. Reload the page and try again.");
  if (!isValidName(to, session.provider, "user")) return fail(400, `That doesn't look like a ${providerName(session.provider)} username.`);

  let access;
  try {
    access = await getOrgAccess(session, org);
  } catch (error) {
    if (error instanceof AccessError || error instanceof GitHubError) return fail(403, "Only organization owners can share the dashboard.");
    throw error;
  }
  if (!access.canShare) return fail(403, "Only organization owners can share the dashboard.");

  const member = access.org.members.find((m) => m.login.toLowerCase() === to.toLowerCase());
  if (!member) return fail(400, `@${to} isn't a member of ${access.org.login}. Only members can open its dashboard.`);
  if (member.login.toLowerCase() === access.viewer.login.toLowerCase()) return fail(400, "You can already see everything.");

  const value = await sealPass(
    { org: access.org.login, to: member.login, by: access.viewer.login, provider: session.provider },
    getConfig().sessionSecret,
    days * DAY,
  );
  const base = getConfig().baseUrl ?? request.nextUrl.origin;
  return NextResponse.json({
    url: new URL(`/api/team-pass?t=${encodeURIComponent(value)}`, base).toString(),
    to: { login: member.login, name: member.name, email: member.email || null },
    expiresAt: Math.floor(Date.now() / 1000) + days * DAY,
  });
}

/** Opening a share link: keep the pass on this browser and go to the dashboard (signing in first if needed). */
export async function GET(request: NextRequest) {
  await connection();
  const config = getConfig();
  const base = config.baseUrl ?? request.nextUrl.origin;
  const value = request.nextUrl.searchParams.get("t") ?? "";
  const pass = value ? await unsealPass(value, config.sessionSecret) : null;
  if (!pass) return NextResponse.redirect(new URL("/team-pass/invalid", base));
  await keepTeamPass(pass, value);
  return NextResponse.redirect(new URL(`/org/${encodeURIComponent(pass.org)}`, base));
}
