import { connection, NextResponse } from "next/server";
import { AUTHOR_URL, REVIEW_MESSAGE } from "@/lib/site";

/**
 * "Coffee & a review": forwards to the maker's WhatsApp with a review started. The number lives in
 * AUTHOR_WHATSAPP (digits with the country code) and only leaves the server in this redirect.
 * Without it, the maker's GitHub profile.
 */
export async function GET() {
  await connection();
  const digits = (process.env.AUTHOR_WHATSAPP ?? "").replace(/\D/g, "");
  const target = digits.length >= 8 ? `https://wa.me/${digits}?text=${encodeURIComponent(REVIEW_MESSAGE)}` : AUTHOR_URL;
  return NextResponse.redirect(target, { status: 302, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
