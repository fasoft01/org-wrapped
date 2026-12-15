import { NextResponse } from "next/server";
import { getGitHubSession } from "@/lib/auth/session";
import { joinShowdown } from "@/lib/showdown/service";
import { visitorId } from "@/lib/visitor";
import { showdownFailure } from "@/lib/showdown/http";

/**
 * Joins a showdown: as the signed-in person (empty body), or by a username in the body,
 * { username } (a visitor joining by name, or the creator adding a player).
 */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getGitHubSession();
  const { code } = await params;
  const body = (await request.json().catch(() => null)) as { username?: unknown } | null;
  const username = typeof body?.username === "string" ? body.username : null;
  if (!session && !username) return NextResponse.json({ error: "Type your GitHub username, or sign in." }, { status: 400 });
  try {
    // A typed username wins: that's a visitor joining by name, or the creator adding someone.
    const as = username ? { username, visitor: await visitorId(), addedBy: session?.login } : { session: session! };
    const player = await joinShowdown(code.toUpperCase(), as);
    return NextResponse.json({ login: player.login, avatarUrl: player.avatarUrl });
  } catch (error) {
    return showdownFailure(error);
  }
}
