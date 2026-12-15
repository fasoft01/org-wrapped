import { connection, type NextRequest } from "next/server";
import { avatarSourceAllowed } from "@/lib/avatar";
import { getConfig } from "@/lib/config";

/**
 * GitLab avatars, passed through this site so the Content-Security-Policy can stay "images from
 * here and GitHub only". It fetches nothing but images, and only from the GitLab this deployment
 * signs in with and Gravatar (which GitLab uses for people without an upload). SVG is refused: it
 * can carry script, and this answer is served from the site's own address.
 */
const TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);
const MAX_BYTES = 1024 * 1024;

export async function GET(request: NextRequest) {
  await connection();
  const src = request.nextUrl.searchParams.get("src") ?? "";
  if (!avatarSourceAllowed(src, getConfig().gitlab?.url ?? null)) return new Response("Not an avatar.", { status: 400 });

  // Redirects are followed by hand, so each hop is checked against the same list.
  let response: Response | null = null;
  let next = src;
  for (let hop = 0; hop < 3; hop++) {
    response = await fetch(next, { redirect: "manual", headers: { "User-Agent": "org-wrapped" }, cache: "no-store" }).catch(() => null);
    const location = response && response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
    if (!location) break;
    next = new URL(location, next).toString();
    if (!avatarSourceAllowed(next, getConfig().gitlab?.url ?? null)) return new Response("Not an avatar.", { status: 400 });
  }
  if (!response?.ok) return new Response("No avatar.", { status: 404 });

  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!TYPES.has(type) || Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return new Response("Not an avatar.", { status: 415 });
  }
  const body = await response.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return new Response("Not an avatar.", { status: 415 });
  return new Response(body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
