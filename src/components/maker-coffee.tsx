"use client";

import { useRef, type PointerEvent } from "react";
import { AUTHOR, REPO_URL } from "@/lib/site";
import { GitHubIcon } from "./ui";

/** Fixed star positions, so server and browser draw the same sky. */
const STARS = Array.from({ length: 46 }, (_, i) => ({
  left: `${(i * 37.7) % 100}%`,
  top: `${(i * 61.3 + 7) % 100}%`,
  size: i % 7 === 0 ? 3 : i % 3 === 0 ? 2 : 1,
  delay: `${((i * 0.73) % 4).toFixed(2)}s`,
}));

const PLANETS = [
  { orbit: "maker-orbit-a", size: "size-4", tone: "bg-vermilion shadow-[0_0_18px_#ff4a1c]" },
  { orbit: "maker-orbit-b", size: "size-3", tone: "bg-cobalt shadow-[0_0_16px_#1f3cff]" },
  { orbit: "maker-orbit-c", size: "size-2.5", tone: "bg-pink shadow-[0_0_14px_#ff5c8a]" },
];

/**
 * The maker's card: a photo in orbit, a coffee cup for a moon, and a link to star the repo. Tilts toward the pointer; holds still for anyone who prefers less motion.
 */
export function MakerCoffee({ className = "" }: { className?: string }) {
  const card = useRef<HTMLDivElement>(null);

  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !card.current) return;
    const r = card.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.current.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
    card.current.style.setProperty("--ry", `${(x * 10).toFixed(2)}deg`);
    card.current.style.setProperty("--gx", `${((x + 0.5) * 100).toFixed(1)}%`);
    card.current.style.setProperty("--gy", `${((y + 0.5) * 100).toFixed(1)}%`);
  };
  const reset = () => {
    for (const v of ["--rx", "--ry", "--gx", "--gy"]) card.current?.style.removeProperty(v);
  };

  return (
    <section aria-labelledby="maker-coffee" className={`@container [perspective:1400px] ${className}`}>
      <div
        ref={card}
        onPointerMove={tilt}
        onPointerLeave={reset}
        className="maker-card relative isolate mx-auto flex max-w-5xl flex-col items-center gap-10 overflow-hidden rounded-[36px] border border-white/10 bg-night px-6 py-12 text-paper shadow-[0_30px_80px_-20px_rgba(31,60,255,0.45)] sm:px-12 @3xl:flex-row @3xl:gap-14 @3xl:py-14"
      >
        {/* Sky: aurora, a light that follows the pointer, and stars. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="maker-aurora absolute -top-1/3 -left-1/4 size-[70%] rounded-full bg-cobalt/40 blur-[90px]" />
          <div className="maker-aurora maker-aurora-late absolute -right-1/4 -bottom-1/3 size-[65%] rounded-full bg-vermilion/35 blur-[90px]" />
          <div className="maker-glow absolute inset-0" />
          {STARS.map((s, i) => (
            <span
              key={i}
              className="maker-star absolute rounded-full bg-white"
              style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay }}
            />
          ))}
        </div>

        {/* The maker, in orbit. */}
        <div className="relative grid size-64 shrink-0 place-items-center sm:size-72" aria-hidden="false">
          <div aria-hidden="true" className="maker-halo absolute inset-6 rounded-full" />
          <div aria-hidden="true" className="absolute inset-0 rounded-full border border-dashed border-white/15" />
          <div aria-hidden="true" className="absolute inset-10 rounded-full border border-white/10" />
          {PLANETS.map((p) => (
            <span key={p.orbit} aria-hidden="true" className={`maker-orbit ${p.orbit} absolute inset-0`}>
              <span className={`absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ${p.size} ${p.tone}`} />
            </span>
          ))}
          {/* eslint-disable-next-line @next/next/no-img-element -- a small, fixed photo; no optimizer needed */}
          <img
            src="/maker.jpg"
            alt={AUTHOR.handle}
            width={400}
            height={400}
            className="maker-float relative size-40 rounded-full border-4 border-night object-cover ring-2 ring-sun/80 sm:size-44"
          />
          {/* The coffee moon. */}
          <span aria-hidden="true" className="maker-orbit maker-orbit-cup absolute inset-[-6px]">
            <span className="maker-cup absolute top-1/2 right-0 grid size-14 translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-sun shadow-[0_0_30px_rgba(255,216,74,0.7)]">
              <CoffeeCup />
            </span>
          </span>
        </div>

        <div className="relative text-center @3xl:text-left">
          <p className="font-mono text-xs tracking-[0.2em] text-sun">
            <span className="uppercase">Behind the wrap</span> · {AUTHOR.handle}
          </p>
          <h2 id="maker-coffee" className="display mt-3 text-[clamp(40px,6vw,68px)] leading-[0.92]">
            Enjoyed it? <span className="maker-shine">Leave a star.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-md text-lg leading-relaxed text-paper/75 @3xl:mx-0">
            Org Wrapped is made by one developer, a lot of late commits and plenty of coffee. If your wrap made you smile, a star on GitHub
            is the best way to say thanks.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3 @3xl:justify-start">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="maker-cta group relative inline-flex h-14 items-center gap-2.5 overflow-hidden rounded-full bg-sun px-7 text-lg font-bold text-ink transition hover:-translate-y-0.5 active:scale-[0.98]"
            >
              <GitHubIcon />
              Star on GitHub
              <StarIcon />
            </a>
          </div>
          <p className="mt-4 font-mono text-xs text-paper/50">It&apos;s free, takes a second, and helps other devs find it.</p>
        </div>
      </div>
    </section>
  );
}

function StarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-5 fill-ink/0 stroke-ink transition group-hover:scale-110 group-hover:fill-ink"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.5-4.2 6.1-.8z" />
    </svg>
  );
}

function CoffeeCup() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 text-ink" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path className="maker-steam" d="M12 4c-1.5 2 1.5 3 0 5" />
      <path className="maker-steam maker-steam-late" d="M17 3c-1.5 2 1.5 3 0 5" />
      <path d="M6 12h17v6a7 7 0 0 1-7 7h-3a7 7 0 0 1-7-7z" fill="#121110" fillOpacity="0.12" />
      <path d="M23 14h2a3 3 0 0 1 0 6h-2.5" />
      <path d="M5 28h20" />
    </svg>
  );
}
