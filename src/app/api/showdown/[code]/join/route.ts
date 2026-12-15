import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { joinShowdown } from "@/lib/showdown/service";
import { visitorId } from "@/lib/visitor";
import { showdownFailure } from "@/lib/showdown/http";

/**
 * Joins a showdown: as the signed-in person, or (signed out) by a username in the body,
 * { username }. Signing in wins when both are there.
 */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSession();
  const { code } = await params;
  const body = (await request.json().catch(() => null)) as { username?: unknown } | null;
  const username = typeof body?.username === "string" ? body.username : null;
  if (!session && !username) return NextResponse.json({ error: "Type your GitHub username, or sign in." }, { status: 400 });
  try {
    const as = session ? { session } : { username: username!, visitor: await visitorId() };
    const player = await joinShowdown(code.toUpperCase(), as);
    return NextResponse.json({ login: player.login, avatarUrl: player.avatarUrl });
  } catch (error) {
    return showdownFailure(error);
  }
}
