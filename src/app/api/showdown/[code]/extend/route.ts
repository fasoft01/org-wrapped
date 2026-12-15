import { NextResponse } from "next/server";
import { getGitHubSession } from "@/lib/auth/session";
import { showdownFailure } from "@/lib/showdown/http";
import { extendShowdown } from "@/lib/showdown/service";

/** The creator moves the reveal later: { by: "30m" | "1h" | "3h" | "24h" } or { endsAt: ISO time }. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getGitHubSession();
  if (!session) return NextResponse.json({ error: "Sign in as the showdown's creator." }, { status: 401 });
  const { code } = await params;
  const body = (await request.json().catch(() => null)) as { by?: unknown; endsAt?: unknown } | null;
  try {
    const showdown = await extendShowdown(session, code.toUpperCase(), body ?? {});
    return NextResponse.json({ endsAt: showdown.endsAt });
  } catch (error) {
    return showdownFailure(error);
  }
}
