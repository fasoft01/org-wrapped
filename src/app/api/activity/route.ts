import { connection, NextResponse, type NextRequest } from "next/server";
import { deviceOf, isBot, sourceOf } from "@/lib/activity/classify";
import { capture, posthogConfig } from "@/lib/activity/posthog";
import { anonymousVisitor, getSnapshot } from "@/lib/activity/server";
import { isKnownTimeZone } from "@/lib/activity/timezone";
import { isKind, isRange } from "@/lib/activity/types";
import { allow } from "@/lib/rate-limit";
import { visitorId } from "@/lib/visitor";

/** What the live globe shows: public, anonymous, cached for everyone. */
export async function GET(request: NextRequest) {
  await connection();
  const range = request.nextUrl.searchParams.get("range") ?? "live";
  if (!isRange(range)) return NextResponse.json({ error: "Unknown range." }, { status: 400 });
  try {
    const snapshot = await getSnapshot(range);
    return NextResponse.json(snapshot, { headers: { "Cache-Control": "public, max-age=10, stale-while-revalidate=30" } });
  } catch (error) {
    console.error("live globe: PostHog query failed", error);
    return NextResponse.json({ error: "Live data is unavailable right now." }, { status: 503 });
  }
}

/** A wrap started: sent by the story player with sendBeacon. Always 204, so the page never waits on it. */
export async function POST(request: NextRequest) {
  await connection();
  const done = new NextResponse(null, { status: 204 });
  const config = posthogConfig();
  if (!config) return done;

  const userAgent = request.headers.get("user-agent") ?? "";
  if (isBot(userAgent)) return done;
  const ip = await visitorId();
  // A story replayed in a loop is still one person: cap what one connection can add.
  if (!allow(`activity:${ip}`, 20, 10 * 60_000)) return done;

  const body = (await request.json().catch(() => null)) as { kind?: unknown; referrer?: unknown; tag?: unknown; timeZone?: unknown } | null;
  if (!isKind(body?.kind)) return done;
  const referrer = typeof body.referrer === "string" ? body.referrer.slice(0, 500) : "";
  const tag = typeof body.tag === "string" ? body.tag : "";

  try {
    await capture(config, await anonymousVisitor(ip, userAgent), {
      kind: body.kind,
      device: deviceOf(userAgent),
      source: sourceOf(referrer, tag, request.nextUrl.hostname),
      ip,
      timeZone: isKnownTimeZone(body.timeZone) ? body.timeZone : null,
    });
  } catch (error) {
    console.error("live globe: PostHog capture failed", error);
  }
  return done;
}
