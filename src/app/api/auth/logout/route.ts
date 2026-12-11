import { NextResponse, type NextRequest } from "next/server";
import { endSession } from "@/lib/auth/session";
import { getConfig } from "@/lib/config";

/** POST only, so a link or image on another site can't sign people out. */
export async function POST(request: NextRequest) {
  await endSession();
  return NextResponse.redirect(new URL("/", getConfig().baseUrl ?? request.nextUrl.origin), 303);
}
