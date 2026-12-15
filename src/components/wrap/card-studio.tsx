"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CARD_COLORS, CARD_STYLES, withCardOptions, type CardColorId, type CardStyle } from "@/lib/share-card/options";
import type { Wrap } from "@/lib/wrap/types";
import { HoloTilt } from "../effects/holo-tilt";
import { ReelMaker } from "./reel-maker";

/**
 * The last slide: pick a style and a colour, see the real image, and send it.
 * Share hands the PNG itself to the phone's share sheet (WhatsApp, Instagram,
 * X...) where that's supported, and falls back to copying.
 */
export function CardStudio({
  imageHref,
  fileName,
  text,
  link,
  wrap,
}: {
  /** With it, the studio can also record the wrap as a video. */
  wrap?: Wrap;
  imageHref: string;
  fileName: string;
  /** What goes with the image: the one-line summary. */
  text: string;
  /** A page others can open (public wraps and the demo); private wraps have none. */
  link?: string;
}) {
  const [style, setStyle] = useState<CardStyle>("poster");
  const [color, setColor] = useState<CardColorId>("vermilion");
  const [phase, setPhase] = useState<"loading" | "ready" | "failed">("loading");
  /** Seconds the current card has been printing: the message changes so a slow print never looks stuck. */
  const [waited, setWaited] = useState(0);
  /** Bumped by "Try again", so the browser asks for the image afresh instead of reusing the failure. */
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const href = useMemo(() => withCardOptions(imageHref, style, color), [imageHref, style, color]);
  const src = attempt ? `${href}&attempt=${attempt}` : href;

  useEffect(() => {
    if (phase !== "loading") return;
    const timer = setInterval(() => setWaited((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [phase, src]);

  // The card is 4:5: fit the largest such box into whatever space the slide leaves.
  const slot = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const el = slot.current;
    if (!el) return;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      const w = Math.min(width, height * 0.8);
      setBox({ width: w, height: w * 1.25 });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Warm the other styles in this colour, so switching feels instant: only once the card on screen
  // is done, so they don't compete with it for the server.
  useEffect(() => {
    if (phase !== "ready") return;
    for (const s of CARD_STYLES) if (s.id !== style) new Image().src = withCardOptions(imageHref, s.id, color);
  }, [phase, imageHref, style, color]);

  const pick = (next: { style?: CardStyle; color?: CardColorId }) => {
    if ((next.style ?? style) === style && (next.color ?? color) === color) return;
    setPhase("loading");
    setWaited(0);
    setAttempt(0);
    setStatus(null);
    if (next.style) setStyle(next.style);
    if (next.color) setColor(next.color);
  };

  const absoluteLink = () => (link ? new URL(link, window.location.origin).toString() : undefined);
  const flash = (message: string) => {
    setStatus(message);
    setTimeout(() => setStatus(null), 2500);
  };

  const share = async () => {
    const url = absoluteLink();
    // Always end with an invitation, so whoever sees the post can make their own.
    const message = `${text}${url ? ` ${url}` : ""} Make yours: ${window.location.origin}`;
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], `${fileName}-${style}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: message });
        return;
      }
      if (navigator.share) {
        await navigator.share({ text: message, url });
        return;
      }
      await navigator.clipboard.writeText(message);
      flash("Copied: paste it with the image you saved");
    } catch (error) {
      if ((error as Error).name !== "AbortError") flash("Sharing isn't available here: save the image instead");
    }
  };

  const copy = async () => {
    const url = absoluteLink();
    try {
      await navigator.clipboard.writeText(url ? `${text} ${url}` : text);
      flash("Copied to clipboard");
    } catch {
      flash("Couldn't reach the clipboard");
    }
  };

  return (
    <div className="relative flex h-full flex-col gap-[3cqw] p-[6cqw] pt-[19cqw]">
      <div ref={slot} className="flex min-h-0 flex-1 items-center justify-center">
        <HoloTilt className="relative overflow-hidden rounded-[4cqw] shadow-2xl" style={box ?? { visibility: "hidden" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={src}
            src={src}
            alt={`Share card, ${style} style`}
            onLoad={() => setPhase("ready")}
            onError={() => setPhase("failed")}
            className={`holo-face block h-full w-full object-cover ${phase === "ready" ? "" : "invisible"}`}
          />
          {phase === "loading" && (
            <div className="card-shimmer absolute inset-0 flex flex-col items-center justify-center gap-[2cqw] p-[8cqw] text-center">
              <span className="card-printing-dot size-[3cqw] rounded-full bg-vermilion" aria-hidden="true" />
              <p role="status" aria-live="polite" className="text-[4.4cqw] font-bold text-paper">
                {printingMessage(waited)}
              </p>
              <p className="text-[3.2cqw] text-paper/70">
                {waited < 4 ? "Laying out your year" : "Big years take a moment to print. Hang tight."}
              </p>
            </div>
          )}
          {phase === "failed" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-[3cqw] bg-[#1d1b19] p-[8cqw] text-center">
              <p role="alert" className="text-[4.4cqw] font-bold text-paper">
                This card didn&apos;t print
              </p>
              <p className="text-[3.2cqw] text-paper/70">The server may be busy waking up. A second try usually works.</p>
              <button
                onClick={() => {
                  setPhase("loading");
                  setWaited(0);
                  setAttempt((n) => n + 1);
                }}
                className="min-h-10 rounded-full bg-paper px-[5cqw] text-[3.8cqw] font-bold text-ink"
              >
                Try again
              </button>
            </div>
          )}
        </HoloTilt>
      </div>

      <div className="flex items-center justify-between gap-[2cqw]">
        <div role="radiogroup" aria-label="Card style" className="flex rounded-full bg-white/10 p-[0.8cqw]">
          {CARD_STYLES.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={style === s.id}
              onClick={() => pick({ style: s.id })}
              className={`min-h-9 rounded-full px-[3cqw] py-[1.4cqw] text-[3.4cqw] font-semibold transition ${
                style === s.id ? "bg-paper text-ink" : "text-paper/75 hover:text-paper"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Card colour" className="flex gap-[1.6cqw]">
          {(Object.keys(CARD_COLORS) as CardColorId[]).map((id) => (
            <button
              key={id}
              role="radio"
              aria-checked={color === id}
              aria-label={CARD_COLORS[id].label}
              onClick={() => pick({ color: id })}
              className={`size-[6.5cqw] min-h-6 min-w-6 rounded-full transition ${
                color === id ? "ring-[0.8cqw] ring-paper ring-offset-[0.6cqw] ring-offset-ink" : "ring-1 ring-white/45"
              }`}
              style={{ background: CARD_COLORS[id].bg }}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[1.4fr_1fr] gap-[2cqw]">
        <button
          onClick={share}
          className="flex h-[12.5cqw] min-h-12 items-center justify-center gap-[2cqw] rounded-full bg-vermilion text-[4.4cqw] font-bold text-white"
        >
          <svg viewBox="0 0 24 24" className="size-[5cqw]" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Share
        </button>
        <a
          href={href}
          download={`${fileName}-${style}.png`}
          className="flex h-[12.5cqw] min-h-12 items-center justify-center rounded-full bg-paper text-[4.2cqw] font-bold text-ink"
        >
          Save image
        </a>
      </div>
      {wrap && <ReelMaker wrap={wrap} cardUrl={href} fileName={`${fileName}-reel`} />}
      <button onClick={copy} className="text-[3.6cqw] font-semibold text-paper/80 underline underline-offset-4">
        Copy as text
      </button>
      <p role="status" aria-live="polite" className="min-h-[4cqw] text-center text-[3.3cqw] text-sun">
        {status}
      </p>
    </div>
  );
}

/** What the card overlay says while the image renders, by seconds waited. */
function printingMessage(seconds: number): string {
  if (seconds < 4) return "Printing your card…";
  if (seconds < 12) return "Still printing…";
  if (seconds < 25) return "Adding the finishing touches…";
  return "Nearly there…";
}
