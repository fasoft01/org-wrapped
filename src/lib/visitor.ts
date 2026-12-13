import "server-only";
import { headers } from "next/headers";

/**
 * Who is asking, for rate limiting. Behind a proxy (Render, Vercel, Caddy) the
 * client address is the last entry the proxy appended to X-Forwarded-For; the
 * earlier entries come from the client and can be made up.
 */
export async function visitorId(): Promise<string> {
  const h = await headers();
  const forwarded = h
    .get("x-forwarded-for")
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return forwarded?.at(-1) ?? h.get("x-real-ip") ?? "unknown";
}
