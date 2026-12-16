import { connection, NextResponse } from "next/server";
import { getTotals } from "@/lib/activity/server";

/** All-time wraps, people and countries for the landing page: public, anonymous, cached. */
export async function GET() {
  await connection();
  try {
    const totals = await getTotals();
    return NextResponse.json(totals, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  } catch (error) {
    console.error("live globe: PostHog totals query failed", error);
    return NextResponse.json({ error: "Totals are unavailable right now." }, { status: 503 });
  }
}
