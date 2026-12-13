import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { AccessError, getPublicWrap, getViewer, getWrap } from "@/lib/data";
import { visitorId } from "@/lib/visitor";
import { DEMO_AVATAR_DATA_URL, demoActivity } from "@/lib/demo";
import { GitHubError } from "@/lib/github/client";
import { isValidLogin, parseYear } from "@/lib/github/validate";
import { computeWrap, summaryStats, type Wrap } from "@/lib/wrap";

/**
 * The shareable PNG for a wrap:
 *   /api/card/demo
 *   /api/card/me?year=2026
 *   /api/card/u/<login>?year=2026   (public lookup, no sign-in)
 *   /api/card/{org}/{login}?year=2026
 * Same access rules as the wrap pages.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/card/[...slug]">) {
  const { slug } = await params;
  const year = parseYear(request.nextUrl.searchParams.get("year") ?? undefined);

  let wrap: Wrap;
  if (slug.length === 1 && slug[0] === "demo") {
    wrap = computeWrap(demoActivity(2026), { today: "2026-12-31" });
    wrap = { ...wrap, user: { ...wrap.user, avatarUrl: DEMO_AVATAR_DATA_URL } };
  } else if (slug.length === 2 && slug[0] === "u" && isValidLogin(slug[1])) {
    try {
      wrap = await getPublicWrap(slug[1], year, await visitorId());
    } catch (error) {
      if (error instanceof AccessError) return new Response(error.reason, { status: error.reason === "user-not-found" ? 404 : 429 });
      if (error instanceof GitHubError) return new Response(error.message, { status: 502 });
      throw error;
    }
  } else {
    const session = await getSession();
    if (!session) return new Response("Sign in first.", { status: 401 });
    try {
      if (slug.length === 1 && slug[0] === "me") {
        const viewer = await getViewer(session);
        wrap = (await getWrap(session, null, viewer.login, year)).wrap;
      } else if (slug.length === 2 && isValidLogin(slug[0]) && isValidLogin(slug[1])) {
        wrap = (await getWrap(session, slug[0], slug[1], year)).wrap;
      } else {
        return new Response("Not found.", { status: 404 });
      }
    } catch (error) {
      if (error instanceof AccessError) return new Response(error.reason, { status: error.reason === "user-not-found" ? 404 : 403 });
      if (error instanceof GitHubError) return new Response(error.message, { status: 502 });
      throw error;
    }
  }

  return new ImageResponse(<Card wrap={wrap} />, {
    width: 1080,
    height: 1350,
    fonts: await loadFonts(),
    headers: {
      "Cache-Control": "private, max-age=900",
      "Content-Disposition": `attachment; filename="${wrap.user.login}-${wrap.year}-wrapped.png"`,
    },
  });
}

const FONT_DIR = join(process.cwd(), "assets", "fonts");
type CardFont = { name: string; data: Buffer; weight: 400 | 600 | 900; style: "normal" };
let fonts: Promise<CardFont[]> | null = null;

/** The site's own typefaces, read once per process (see next.config outputFileTracingIncludes). */
function loadFonts(): Promise<CardFont[]> {
  fonts ??= Promise.all([
    readFile(join(FONT_DIR, "SofiaSansCondensed-Black.ttf")).then((data): CardFont => ({
      name: "Display",
      data,
      weight: 900,
      style: "normal",
    })),
    readFile(join(FONT_DIR, "InstrumentSans-Regular.ttf")).then((data): CardFont => ({ name: "Text", data, weight: 400, style: "normal" })),
    readFile(join(FONT_DIR, "InstrumentSans-SemiBold.ttf")).then((data): CardFont => ({
      name: "Text",
      data,
      weight: 600,
      style: "normal",
    })),
  ]).catch((error) => {
    fonts = null; // retry next time rather than caching a failure
    throw error;
  });
  return fonts;
}

const DISPLAY = { fontFamily: "Display", fontWeight: 900 } as const;

/** GitHub avatars take a size parameter; inline data URLs are used as they are. */
function avatarAt(url: string, size: number): string {
  if (url.startsWith("data:")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}s=${size}`;
}

/** Satori layout: flexbox only, inline styles only. */
function Card({ wrap: w }: { wrap: Wrap }) {
  const stats = summaryStats(w);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#ff4a1c",
        color: "#fff",
        padding: 80,
        fontFamily: "Text",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={avatarAt(w.user.avatarUrl, 240)}
          width={120}
          height={120}
          style={{ borderRadius: 120, border: "6px solid #fff" }}
          alt=""
        />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 44, fontWeight: 600 }}>{w.user.name ?? w.user.login}</div>
          <div style={{ fontSize: 30, opacity: 0.85 }}>{`@${w.user.login}${w.organization ? ` · ${w.organization}` : ""}`}</div>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 80 }}>
        <div style={{ fontSize: 40, fontWeight: 600 }}>{`My ${w.year} in code. I was`}</div>
        <div style={{ ...DISPLAY, fontSize: 150, lineHeight: 0.9, color: "#ffd84a", letterSpacing: -3, marginTop: 12 }}>
          {w.nickname.title}
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", marginTop: "auto", rowGap: 48 }}>
        {stats.map(({ value, label }) => (
          <div key={label} style={{ display: "flex", flexDirection: "column", width: "33.33%" }}>
            <div style={{ ...DISPLAY, fontSize: 104, lineHeight: 1, letterSpacing: -1 }}>{value}</div>
            <div style={{ fontSize: 28, opacity: 0.9 }}>{label}</div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: 72,
          paddingTop: 32,
          borderTop: "3px solid rgba(255,255,255,.35)",
          fontSize: 28,
        }}
      >
        <div style={{ ...DISPLAY, display: "flex", fontSize: 36 }}>Org Wrapped</div>
        <div style={{ display: "flex", opacity: 0.85 }}>{`${w.calendar.activeDays} active days`}</div>
      </div>
    </div>
  );
}
