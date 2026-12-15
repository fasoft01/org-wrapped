import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { joinShowdown } from "@/lib/showdown/service";
import { showdownFailure } from "@/lib/showdown/http";

/** Joins the signed-in person to a showdown, with a snapshot of their year. */
export async function POST(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to join." }, { status: 401 });
  const { code } = await params;
  try {
    const player = await joinShowdown(session, code.toUpperCase());
    return NextResponse.json({ login: player.login });
  } catch (error) {
    return showdownFailure(error);
  }
}
