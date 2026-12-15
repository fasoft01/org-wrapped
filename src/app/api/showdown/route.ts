import { NextResponse, type NextRequest } from "next/server";
import { getGitHubSession } from "@/lib/auth/session";
import { showdownFailure } from "@/lib/showdown/http";
import { createShowdown } from "@/lib/showdown/service";

/** Starts a showdown: { name, mode: "year" | "sprint", duration: "3h" | "24h" | "7d" | "custom", endsAt? }. */
export async function POST(request: NextRequest) {
  const session = await getGitHubSession();
  if (!session) return NextResponse.json({ error: "Sign in to start a showdown." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    const showdown = await createShowdown(session, body ?? {});
    return NextResponse.json({ code: showdown.code });
  } catch (error) {
    return showdownFailure(error);
  }
}
