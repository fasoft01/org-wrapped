"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Globe } from "./globe";
import { toCountries, toPings, toPins } from "./live-board";
import { Flag } from "./persona";
import { useActivity } from "./use-activity";

/** The landing page's window onto /live: today's globe and three numbers. */
export function LiveSection() {
  const { snapshot } = useActivity("day");
  const live = useActivity("live").snapshot;
  const pins = useMemo(() => toPins(snapshot), [snapshot]);
  const countries = useMemo(() => toCountries(snapshot), [snapshot]);
  const pings = useMemo(() => toPings(live), [live]);
  const top = snapshot?.countries.slice(0, 4) ?? [];

  return (
    <section aria-labelledby="live-heading" className="relative overflow-hidden bg-night text-paper">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_75%_50%,rgba(255,74,28,0.16),transparent_70%)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-6 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,26rem)_1fr] lg:py-20">
        <div>
          <p className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-sun uppercase">
            <span className="relative grid size-2 place-items-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-[#3ddc84] opacity-70" />
              <span className="relative size-2 rounded-full bg-[#3ddc84]" />
            </span>
            {live ? `${live.people} unwrapping right now` : "Live"}
          </p>
          <h2 id="live-heading" className="display mt-3 text-[clamp(40px,6vw,64px)] leading-[0.92]">
            Unwrapping, <span className="text-vermilion">around the world.</span>
          </h2>
          <dl className="mt-8 grid grid-cols-3 gap-3">
            {[
              ["Developers", snapshot?.people],
              ["Wraps", snapshot?.wraps],
              ["Countries", snapshot?.countries.length],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <dt className="font-mono text-[10px] font-bold tracking-[0.18em] text-paper/45 uppercase">{label}</dt>
                <dd className="display mt-1 text-4xl">{value === undefined ? "–" : Number(value).toLocaleString("en")}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-paper/45">
            Last 24 hours{snapshot?.sample ? " · sample data until analytics is connected" : ""}. Anonymous and city-level only.
          </p>
          {top.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {top.map((c) => (
                <li key={c.key} className="flex h-9 items-center gap-2 rounded-xl bg-white/[0.06] px-3 text-sm font-semibold">
                  <Flag code={c.key} className="text-base" />
                  {c.label}
                  <span className="font-normal text-paper/50">{c.count}</span>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/live"
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-vermilion px-6 font-semibold text-white shadow-[0_10px_30px_rgba(255,74,28,0.35)] transition hover:translate-x-0.5"
          >
            Open the live globe <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="relative aspect-square w-full max-w-[40rem] justify-self-center">
          <Globe pins={pins} countries={countries} pings={pings} compact />
        </div>
      </div>
    </section>
  );
}
