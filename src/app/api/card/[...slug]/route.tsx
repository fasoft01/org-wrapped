import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { AccessError, getPublicWrap, getViewer, getWrap } from "@/lib/data";
import { visitorId } from "@/lib/visitor";
import { DEMO_AVATAR_DATA_URL, demoActivity } from "@/lib/demo";
import { GitHubError } from "@/lib/github/client";
import { upstreamAvatar } from "@/lib/avatar";
import { isValidLogin, isValidName, parseYear } from "@/lib/github/validate";
import { ShareCard } from "@/lib/share-card/designs";
import { VersusCard } from "@/lib/share-card/versus";
import { ShowdownInviteCard, ShowdownPlayerCard, ShowdownPodiumCard } from "@/lib/share-card/showdown";
import { loadShowdown, revealResults, trophyIn } from "@/lib/showdown/service";
import { getConfig } from "@/lib/config";
import { parseProvider } from "@/lib/provider";
import { parseCardOptions } from "@/lib/share-card/options";
import { computeWrap, type Wrap } from "@/lib/wrap";

/**
 * The shareable PNG for a wrap:
 *   /api/card/demo
 *   /api/card/me?year=2026
 *   /api/card/u/<login>?year=2026   (public lookup, no sign-in; add &provider=gitlab for GitLab)
 *   /api/card/{org}/{login}?year=2026
 *   /api/card/vs/<a>/<b>?year=2026   (head to head, public lookups, no sign-in)
 *   /api/card/showdown/<code>        (the invite before the reveal, the podium after)
 *   /api/card/showdown/<code>/<login> (one player's place, nickname, stats and prizes, once it's over)
 * Any of them takes ?style=poster|bento|terminal&color=vermilion|cobalt|sun|pink|ink.
 * Same access rules as the wrap pages.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/card/[...slug]">) {
  const { slug } = await params;
  const year = parseYear(request.nextUrl.searchParams.get("year") ?? undefined);
  // /api/card/u/<login>?provider=gitlab is a public GitLab lookup.
  const lookupProvider = parseProvider(request.nextUrl.searchParams.get("provider")) ?? "github";

  if (slug.length === 3 && slug[0] === "vs") return versusCard(request, slug[1], slug[2], year);
  if (slug.length === 2 && slug[0] === "showdown") return showdownCard(request, slug[1].toUpperCase());
  if (slug.length === 3 && slug[0] === "showdown") return showdownPlayerCard(request, slug[1].toUpperCase(), slug[2]);

  let wrap: Wrap;
  if (slug.length === 1 && slug[0] === "demo") {
    wrap = computeWrap(demoActivity(2026), { today: "2026-12-31" });
    wrap = { ...wrap, user: { ...wrap.user, avatarUrl: DEMO_AVATAR_DATA_URL } };
  } else if (slug.length === 2 && slug[0] === "u" && isValidName(slug[1], lookupProvider, "user")) {
    try {
      wrap = await getPublicWrap(slug[1], year, await visitorId(), false, lookupProvider);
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
      } else if (slug.length === 2 && isValidName(slug[0], session.provider, "org") && isValidName(slug[1], session.provider, "user")) {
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

  // GitLab avatars reach the browser through /api/avatar; the card fetches the original itself.
  wrap = { ...wrap, user: { ...wrap.user, avatarUrl: upstreamAvatar(wrap.user.avatarUrl) } };
  const { style, color } = parseCardOptions(request.nextUrl.searchParams);
  return new ImageResponse(<ShareCard wrap={wrap} style={style} color={color} />, {
    width: 1080,
    height: 1350,
    fonts: await loadFonts(),
    headers: {
      "Cache-Control": "private, max-age=900",
      "Content-Disposition": `attachment; filename="${wrap.user.login}-${wrap.year}-wrapped.png"`,
    },
  });
}

/** The head-to-head card, from both people's public years (the same lookups as the /vs page). */
async function versusCard(request: NextRequest, a: string, b: string, year: number): Promise<Response> {
  if (!isValidLogin(a) || !isValidLogin(b) || a.toLowerCase() === b.toLowerCase()) return new Response("Not found.", { status: 404 });
  let left: Wrap, right: Wrap;
  try {
    const visitor = await visitorId();
    [left, right] = await Promise.all([getPublicWrap(a, year, visitor), getPublicWrap(b, year, visitor)]);
  } catch (error) {
    if (error instanceof AccessError) return new Response(error.reason, { status: error.reason === "user-not-found" ? 404 : 429 });
    if (error instanceof GitHubError) return new Response(error.message, { status: 502 });
    throw error;
  }
  const site = new URL(getConfig().baseUrl ?? request.nextUrl.origin).host;
  return new ImageResponse(<VersusCard left={left} right={right} site={site} />, {
    width: 1080,
    height: 1350,
    fonts: await loadFonts(),
    headers: {
      // Public data only, so link previews and caches may keep it.
      "Cache-Control": "public, max-age=900",
      "Content-Disposition": `inline; filename="${left.user.login}-vs-${right.user.login}-${year}.png"`,
    },
  });
}

/** A showdown's card: the invite while it runs, the podium once the results are in. */
async function showdownCard(request: NextRequest, code: string): Promise<Response> {
  const loaded = await loadShowdown(code);
  if (!loaded) return new Response("Not found.", { status: 404 });
  const { showdown, players, store } = loaded;
  const results = Date.now() >= showdown.endsAt ? await revealResults(showdown, players, store) : null;
  const site = new URL(getConfig().baseUrl ?? request.nextUrl.origin).host;
  const card = results ? (
    <ShowdownPodiumCard showdown={showdown} results={results} site={site} />
  ) : (
    <ShowdownInviteCard showdown={showdown} players={players} site={site} />
  );
  return new ImageResponse(card, {
    width: 1080,
    height: 1350,
    fonts: await loadFonts(),
    headers: {
      // The invite changes as people join; the podium never changes once it's out.
      "Cache-Control": results ? "public, max-age=86400" : "public, max-age=120",
      "Content-Disposition": `inline; filename="showdown-${code}.png"`,
    },
  });
}

/** One player's card from a finished showdown. Public: the results page already shows all of it. */
async function showdownPlayerCard(request: NextRequest, code: string, login: string): Promise<Response> {
  if (!isValidLogin(login)) return new Response("Not found.", { status: 404 });
  const trophy = await trophyIn(code, login);
  if (!trophy) return new Response("Not found.", { status: 404 });
  const site = new URL(getConfig().baseUrl ?? request.nextUrl.origin).host;
  return new ImageResponse(<ShowdownPlayerCard trophy={trophy} site={site} />, {
    width: 1080,
    height: 1350,
    fonts: await loadFonts(),
    headers: {
      // Final results never change.
      "Cache-Control": "public, max-age=86400",
      "Content-Disposition": `inline; filename="showdown-${code}-${trophy.login}.png"`,
    },
  });
}

const FONT_DIR = join(process.cwd(), "assets", "fonts");
type CardFont = { name: string; data: Buffer; weight: 400 | 600 | 700 | 900; style: "normal" };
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
    readFile(join(FONT_DIR, "JetBrainsMono-Regular.ttf")).then((data): CardFont => ({ name: "Mono", data, weight: 400, style: "normal" })),
    readFile(join(FONT_DIR, "JetBrainsMono-Bold.ttf")).then((data): CardFont => ({ name: "Mono", data, weight: 700, style: "normal" })),
  ]).catch((error) => {
    fonts = null; // retry next time rather than caching a failure
    throw error;
  });
  return fonts;
}
