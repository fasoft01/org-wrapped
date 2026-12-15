"use client";

import Link from "next/link";
import { providerName, providerWords } from "@/lib/provider";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { kindOfPath, trackWrapStart } from "@/lib/activity/track";
import { Soundtrack } from "@/lib/music/soundtrack";
import { TRACKS } from "@/lib/music/tracks";
import { summaryStats, type SummaryStat } from "@/lib/wrap/summary";
import type { Mood, Wrap } from "@/lib/wrap/types";
import { HoloTilt } from "../effects/holo-tilt";
import { CardStudio } from "./card-studio";
import { buildCards, PALETTES, shareText, type CardDef } from "./cards";
import { StoryMusic } from "./story-music";

interface Props {
  wrap: Wrap;
  /** Where the close button goes. */
  backHref: string;
  /** Route that renders the shareable PNG for this wrap; without it, the summary offers text only. */
  imageHref?: string;
  /** Shown on the cover of a username lookup, which only sees public activity. */
  publicNote?: string;
  /** A page others can open, sent along when sharing (public wraps and the demo). */
  shareLink?: string;
  /** After a personal sign-in: invite them to switch to organization access and see their rank. */
  teamInvite?: TeamInvite;
}

export interface TeamInvite {
  /** Organizations to name; empty for a general "on a team?" invite. */
  orgs: { login: string; avatarUrl: string }[];
  href: string;
  /** "unlock": sign in with organization access. "open": the team view is ready. "add": the org hasn't added the app. */
  kind?: "unlock" | "open" | "add";
}

const HOLD_TO_PAUSE_MS = 220;

/** A person's wrap: their cards, a summary, and a soundtrack picked by their nickname. */
export function WrapStory({ wrap, backHref, imageHref, publicNote, shareLink, teamInvite }: Props) {
  const cards = useMemo<CardDef[]>(() => [...buildCards(wrap), summaryCard(wrap, imageHref, shareLink)], [wrap, imageHref, shareLink]);
  const restricted = wrap.restricted;
  return (
    <StoryPlayer
      cards={cards}
      owner={{ avatarUrl: wrap.user.avatarUrl, label: `@${wrap.user.login}` }}
      cover={{
        kicker: wrap.project ? `@${wrap.user.login} · ${wrap.project}` : `@${wrap.user.login}`,
        title: `Your ${wrap.year}, wrapped`,
        invite: teamInvite,
        note:
          wrap.missing.length > 0
            ? `${providerName(wrap.provider)} didn't return your ${listOf(wrap.missing)} this time, so they're left out. Everything else is here; reopen the wrap later to try again.`
            : restricted > 0
              ? providerWords(
                  `${restricted.toLocaleString("en-US")} of your contributions are in private repos. They count toward your totals and active days; GitHub keeps their details private.`,
                  wrap.provider,
                )
              : publicNote,
      }}
      mood={wrap.nickname.mood}
      backHref={backHref}
    />
  );
}

/** "a", "a and b", "a, b and c". */
const listOf = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

export interface StoryCover {
  kicker: string;
  title: string;
  note?: string;
  invite?: TeamInvite;
}

/** Plays any list of story cards: progress, tap and keyboard navigation, hold to pause, music. */
export function StoryPlayer({
  cards,
  owner,
  cover,
  mood,
  backHref,
}: {
  cards: CardDef[];
  owner: { avatarUrl: string; label: string };
  cover: StoryCover;
  mood: Mood;
  backHref: string;
}) {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const music = useRef<Soundtrack | null>(null);
  const mutedRef = useRef(muted);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  // Lets a slide (the video recorder) silence the story's music while it plays its own.
  const musicHold = useMemo(
    () => ({
      hold: () => {
        music.current?.setMuted(true);
        return () => music.current?.setMuted(mutedRef.current);
      },
    }),
    [],
  );
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);

  const card = cards[index];
  const isLast = index === cards.length - 1;
  const track = TRACKS[mood];

  const go = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(cards.length - 1, next));
      if (clamped !== index) music.current?.swoosh();
      setIndex(clamped);
    },
    [cards.length, index],
  );

  const tracked = useRef(false);
  const start = async (withMusic: boolean) => {
    setStarted(true);
    if (!tracked.current) {
      tracked.current = true;
      trackWrapStart(kindOfPath(window.location.pathname));
    }
    setMuted(!withMusic);
    if (!withMusic) return;
    music.current ??= new Soundtrack();
    try {
      await music.current.start(mood);
    } catch {
      setMuted(true); // audio unavailable; the story still plays
    }
  };

  const toggleMute = async () => {
    const next = !muted;
    setMuted(next);
    if (!next && !music.current) {
      music.current = new Soundtrack();
      await music.current.start(mood).catch(() => setMuted(true));
    } else {
      music.current?.setMuted(next);
    }
  };

  useEffect(() => () => void music.current?.stop(), []);

  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      } else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, index, go]);

  const onPointerDown = () => {
    held.current = false;
    holdTimer.current = setTimeout(() => {
      held.current = true;
      setPaused(true);
    }, HOLD_TO_PAUSE_MS);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (held.current) {
      setPaused(false);
      return;
    }
    if ((e.target as HTMLElement).closest("a,button")) return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    go(e.clientX - left < width * 0.3 ? index - 1 : index + 1);
  };

  return (
    <StoryMusic.Provider value={musicHold}>
      <div
        className="story-stage fixed inset-0 z-50 flex items-center justify-center transition-colors duration-700"
        style={{ background: card.palette.bg }}
      >
        {/* On larger screens the card colour is darkened around a framed portrait card; on phones the card bleeds into it. */}
        <div className="absolute inset-0 hidden bg-black/35 sm:block" />

        <div className={`relative flex flex-col ${paused ? "paused" : ""}`}>
          <div
            className="story-card @container relative touch-manipulation overflow-hidden select-none sm:shadow-2xl"
            style={{ background: card.palette.bg, color: card.palette.fg }}
            onPointerDown={started ? onPointerDown : undefined}
            onPointerUp={started ? onPointerUp : undefined}
            onPointerLeave={() => holdTimer.current && clearTimeout(holdTimer.current)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {/* Progress segments */}
            <div className="absolute inset-x-[4cqw] top-[3.5cqw] z-10 flex gap-[1.2cqw]" aria-hidden="true">
              {cards.map((c, i) => (
                <div key={c.id} className="h-[0.9cqw] flex-1 overflow-hidden rounded-full" style={{ background: `${card.palette.fg}40` }}>
                  {i < index && <div className="h-full w-full" style={{ background: card.palette.fg }} />}
                  {i === index && started && (
                    <div
                      key={`${c.id}-${index}`}
                      className={isLast ? "h-full w-full" : "segment-fill h-full w-full"}
                      style={{ background: card.palette.fg, ["--duration" as string]: `${c.duration}ms` }}
                      onAnimationEnd={() => !isLast && go(index + 1)}
                    />
                  )}
                </div>
              ))}
            </div>

            {/* Top bar */}
            <div className="absolute inset-x-[4cqw] top-[6.5cqw] z-10 flex items-center justify-between">
              <div className="flex items-center gap-[2cqw] text-[3.6cqw] font-semibold">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    owner.avatarUrl.startsWith("data:")
                      ? owner.avatarUrl
                      : `${owner.avatarUrl}${owner.avatarUrl.includes("?") ? "&" : "?"}s=64`
                  }
                  alt=""
                  className="size-[7cqw] rounded-full"
                />
                {owner.label}
              </div>
              <div className="flex items-center gap-[1cqw]">
                {started && (
                  <>
                    <IconButton label={paused ? "Play" : "Pause"} onClick={() => setPaused((p) => !p)}>
                      {paused ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h4v14H7zM13 5h4v14h-4z" />}
                    </IconButton>
                    <IconButton label={muted ? "Turn music on" : "Mute music"} onClick={toggleMute}>
                      {muted ? (
                        <path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3 2.5-2.5-1-1-2.5 2.5L13 8.5l-1 1 2.5 2.5-2.5 2.5 1 1 2.5-2.5 2.5 2.5 1-1z" />
                      ) : (
                        <path d="M4 9v6h4l5 4V5L8 9H4zm11.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM13 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" />
                      )}
                    </IconButton>
                  </>
                )}
                <Link
                  href={backHref}
                  aria-label="Close"
                  className="grid size-[10cqw] min-h-11 min-w-11 place-items-center rounded-full hover:bg-black/15"
                >
                  <svg viewBox="0 0 24 24" className="size-[5.5cqw] min-h-5 min-w-5" fill="currentColor" aria-hidden="true">
                    <path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6z" />
                  </svg>
                </Link>
              </div>
            </div>

            {/* The card. Keyed so each card's entrance animation replays. */}
            <section
              key={card.id}
              className="card-in h-full"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${cards.length}: ${card.label}`}
            >
              {card.render(started)}
            </section>

            {!started && <Cover cover={cover} trackTitle={track.title} onStart={start} />}
          </div>

          <p className="rotate-hint pointer-events-none fixed inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white">
            Turn your phone upright for the full story
          </p>

          {started && (
            <div className="story-controls hidden items-center justify-between gap-3 pt-4 sm:flex">
              <button
                onClick={() => go(index - 1)}
                disabled={index === 0}
                className="h-11 rounded-full bg-white/15 px-5 text-sm font-semibold text-white backdrop-blur disabled:opacity-40"
              >
                ← Back
              </button>
              <span className="truncate text-sm text-white/80">♪ {track.title}</span>
              <button
                onClick={() => go(index + 1)}
                disabled={isLast}
                className="h-11 rounded-full bg-white px-5 text-sm font-semibold text-ink disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          )}
        </div>
      </div>
    </StoryMusic.Provider>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className="grid size-[10cqw] min-h-11 min-w-11 place-items-center rounded-full hover:bg-black/15"
    >
      <svg viewBox="0 0 24 24" className="size-[5.5cqw] min-h-5 min-w-5" fill="currentColor" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

function Cover({ cover, trackTitle, onStart }: { cover: StoryCover; trackTitle: string; onStart: (music: boolean) => void }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end gap-[5cqw] bg-ink p-[7cqw] text-paper">
      <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
        {[PALETTES.vermilion.bg, PALETTES.cobalt.bg, PALETTES.sun.bg, PALETTES.pink.bg].map((color, i) => (
          <div
            key={color}
            className="absolute aspect-[9/14] w-[58cqw] animate-float rounded-[5cqw] shadow-2xl"
            style={{
              background: color,
              left: `${[-8, 46, 6, 50][i]}cqw`,
              top: `${[6, 2, 34, 30][i]}cqw`,
              ["--tilt" as string]: `${[-12, 9, 6, -7][i]}deg`,
              animationDelay: `${i * 0.7}s`,
            }}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/85 to-transparent" />
      </div>
      <div className="relative">
        <p className="text-[4.4cqw] font-semibold text-sun">{cover.kicker}</p>
        <h1 className="display mt-[1cqw] text-[19cqw] leading-[0.85]">{cover.title}</h1>
      </div>
      <div className="relative flex flex-col gap-[3cqw]">
        <button
          onClick={() => onStart(true)}
          className="flex h-[15cqw] min-h-12 items-center justify-center gap-[2.5cqw] rounded-full bg-vermilion text-[5cqw] font-bold text-white"
        >
          <svg viewBox="0 0 24 24" className="size-[6cqw]" fill="currentColor" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
          Play with music
        </button>
        <button
          onClick={() => onStart(false)}
          className="h-[12cqw] min-h-11 rounded-full border border-white/30 text-[4.2cqw] font-semibold"
        >
          Play without sound
        </button>
        <p className="text-center text-[3.4cqw] opacity-70">
          Soundtrack: “{trackTitle}”, composed live in your browser. Tap the sides or use the arrow keys.
        </p>
        {cover.invite && <InviteCard invite={cover.invite} />}
        {cover.note && (
          <p role="note" className="rounded-[3cqw] bg-sun/15 px-[4cqw] py-[3cqw] text-center text-[3.4cqw] leading-snug text-sun">
            {cover.note}
          </p>
        )}
      </div>
    </div>
  );
}

function summaryCard(w: Wrap, imageHref: string | undefined, shareLink: string | undefined): CardDef {
  const stats = summaryStats(w);
  return {
    id: "summary",
    label: "Summary",
    palette: PALETTES.ink,
    duration: 0,
    render: () =>
      imageHref ? (
        <CardStudio wrap={w} imageHref={imageHref} fileName={`${w.user.login}-${w.year}-wrapped`} text={shareText(w)} link={shareLink} />
      ) : (
        <Summary w={w} stats={stats} imageHref={imageHref} />
      ),
  };
}

function Summary({ w, stats, imageHref }: { w: Wrap; stats: SummaryStat[]; imageHref: string | undefined }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText(w));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex h-full flex-col justify-between gap-[4cqw] p-[7cqw] pt-[20cqw]">
      <HoloTilt className="rounded-[5cqw]">
        <div className="holo-face rounded-[5cqw] bg-vermilion p-[6cqw] text-white">
          <div className="flex items-center gap-[3cqw]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${w.user.avatarUrl}${w.user.avatarUrl.includes("?") ? "&" : "?"}s=120`}
              alt=""
              className="size-[13cqw] rounded-full border-[0.8cqw] border-white"
            />
            <div>
              <div className="text-[4.2cqw] font-semibold">{w.user.name ?? w.user.login}</div>
              <div className="text-[3.6cqw] opacity-85">
                {w.year} wrapped{w.organization ? ` · ${w.organization}` : ""}
              </div>
            </div>
          </div>
          <div className="display mt-[4cqw] text-[13cqw] leading-[0.9] text-sun">{w.nickname.title}</div>
          <dl className="mt-[5cqw] grid grid-cols-3 gap-x-[3cqw] gap-y-[4cqw]">
            {stats.map(({ value, label }) => (
              <div key={label}>
                <dt className="sr-only">{label}</dt>
                <dd className="display tabular text-[9.5cqw] leading-none">{value}</dd>
                <dd className="text-[3.3cqw] opacity-90">{label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </HoloTilt>
      <div className="flex flex-col gap-[2.5cqw]">
        {imageHref && (
          <a
            href={imageHref}
            download
            className="flex h-[13cqw] min-h-12 items-center justify-center rounded-full bg-paper text-[4.4cqw] font-bold text-ink"
          >
            Download share card
          </a>
        )}
        <button onClick={copy} className="h-[12cqw] min-h-11 rounded-full border border-white/30 text-[4.2cqw] font-semibold">
          {copied ? "Copied to clipboard" : "Copy as text"}
        </button>
        {w.truncated && <p className="text-center text-[3.2cqw] opacity-60">Very busy year: timing stats use a sample of your commits.</p>}
      </div>
    </div>
  );
}

/** "You're in acme on GitHub: see your rank." One tap switches to organization access. */
function InviteCard({ invite }: { invite: TeamInvite }) {
  const named = invite.orgs.slice(0, 2).map((o) => o.login);
  const more = invite.orgs.length - named.length;
  return (
    <a
      href={invite.href}
      className="flex items-center gap-[3cqw] rounded-[3cqw] bg-white/[0.08] px-[4cqw] py-[3cqw] ring-1 ring-white/15 transition hover:bg-white/[0.14]"
    >
      {invite.orgs.length > 0 ? (
        <span className="flex shrink-0 -space-x-[2cqw]">
          {invite.orgs.slice(0, 3).map((o) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={o.login} src={`${o.avatarUrl}&s=64`} alt="" className="size-[8cqw] rounded-[2cqw] ring-[0.6cqw] ring-ink" />
          ))}
        </span>
      ) : (
        <span className="shrink-0 text-[6cqw]" aria-hidden="true">
          🏆
        </span>
      )}
      <span className="min-w-0 flex-1 text-left text-[3.4cqw] leading-snug">
        <span className="block font-semibold">
          {invite.orgs.length > 0
            ? `${invite.kind === "open" ? "Your team view at" : "You're in"} ${named.join(" and ")}${more > 0 ? ` and ${more} more` : ""}${invite.kind === "open" ? " is ready" : " on GitHub"}`
            : "On a team on GitHub?"}
        </span>
        <span className="block text-paper/70">
          {invite.kind === "add"
            ? "Add Org Wrapped to see your team's leaderboard and your rank."
            : "See your team's leaderboard and where you rank."}
        </span>
      </span>
      <span className="shrink-0 rounded-full bg-sun px-[3cqw] py-[1.5cqw] text-[3.2cqw] font-bold text-ink">
        {invite.kind === "open" ? "Open →" : invite.kind === "add" ? "Add →" : "Unlock →"}
      </span>
    </a>
  );
}
