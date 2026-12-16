"use client";

import { useState } from "react";

/**
 * Sharing a match-up: the card image to a phone's share sheet (WhatsApp status, Instagram, X...)
 * where that's supported, saving it, or copying the link, which previews as the same card.
 */
export function VersusShare({
  imageHref,
  fileName,
  text,
  title = "Share the result",
  blurb = "Post it on your status and tag whoever's next.",
  label = "Share this match-up",
  link,
}: {
  imageHref: string;
  fileName: string;
  text: string;
  title?: string;
  blurb?: string;
  label?: string;
  /** The page the shared text points to; this page by default. */
  link?: string;
}) {
  const [phase, setPhase] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const src = attempt ? `${imageHref}${imageHref.includes("?") ? "&" : "?"}attempt=${attempt}` : imageHref;

  const flash = (message: string) => {
    setStatus(message);
    setTimeout(() => setStatus(null), 2500);
  };
  const message = () => `${text} ${link ? new URL(link, window.location.origin).href : window.location.href.replace(/[?&]recheck=1/, "")}`;

  const share = async () => {
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], `${fileName}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) return void (await navigator.share({ files: [file], text: message() }));
      if (navigator.share) return void (await navigator.share({ text: message() }));
      await navigator.clipboard.writeText(message());
      flash("Copied: paste it with the image you saved");
    } catch (error) {
      if ((error as Error).name !== "AbortError") flash("Sharing isn't available here: save the image instead");
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message());
      flash("Link copied");
    } catch {
      flash("Couldn't reach the clipboard");
    }
  };

  return (
    <section aria-label={label} className="grid gap-5 rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10 sm:grid-cols-[220px_1fr] sm:p-6">
      <div className="relative mx-auto aspect-[4/5] w-44 overflow-hidden rounded-2xl bg-[#1d1b19] sm:w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={src}
          src={src}
          alt={`${label}: the card`}
          onLoad={() => setPhase("ready")}
          onError={() => setPhase("failed")}
          className={`h-full w-full object-cover ${phase === "ready" ? "" : "invisible"}`}
        />
        {phase === "loading" && (
          <div className="card-shimmer absolute inset-0 flex items-center justify-center p-4 text-center text-sm font-semibold text-paper/80">
            Printing the card…
          </div>
        )}
        {phase === "failed" && (
          <button
            onClick={() => {
              setPhase("loading");
              setAttempt((n) => n + 1);
            }}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-sm text-paper/80"
          >
            <span className="font-semibold text-paper">The card didn&apos;t print</span>
            <span className="underline underline-offset-4">Try again</span>
          </button>
        )}
      </div>

      <div className="flex flex-col justify-center gap-3">
        <h2 className="display text-2xl sm:text-3xl">{title}</h2>
        <p className="text-sm text-paper/70">{blurb}</p>
        <div className="flex flex-wrap gap-3">
          <button onClick={share} className="h-12 rounded-full bg-vermilion px-6 font-bold text-white transition hover:brightness-110">
            Share
          </button>
          <a
            href={src}
            download={`${fileName}.png`}
            className="inline-flex h-12 items-center rounded-full bg-paper px-6 font-bold text-ink"
          >
            Save image
          </a>
          <button onClick={copy} className="h-12 rounded-full bg-white/10 px-6 font-bold text-paper ring-1 ring-white/20">
            Copy link
          </button>
        </div>
        <p role="status" aria-live="polite" className="min-h-5 text-sm text-sun">
          {status}
        </p>
      </div>
    </section>
  );
}
