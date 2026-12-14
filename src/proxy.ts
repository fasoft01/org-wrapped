import { NextResponse, type NextRequest } from "next/server";

/**
 * Google Search Console's "HTML file" verification, served from GOOGLE_SITE_VERIFICATION
 * (the file name Google gives, e.g. google1a2b3c4d5e6f7a8b.html). Read on each request, so
 * it works with a prebuilt Docker image where settings only exist at runtime.
 */
export function proxy(request: NextRequest) {
  const file = process.env.GOOGLE_SITE_VERIFICATION?.trim().replace(/^\//, "");
  if (!file || request.nextUrl.pathname !== `/${file}`) return NextResponse.next();
  return new NextResponse(`google-site-verification: ${file}`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export const config = { matcher: "/:file(google[a-z0-9]+\\.html)" };
