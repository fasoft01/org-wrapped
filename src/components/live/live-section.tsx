"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Globe } from "./globe";
import { TickerTape, toCountries, toPings, toPins } from "./live-board";
import { useActivity, useTotals } from "./use-activity";

/** The landing page's window onto /live: every wrap on the globe, the all-time numbers and the ticker tape. */
export function LiveSection() {
  const { snapshot } = useActivity("all");
  const live = useActivity("live").snapshot;
  const totals = useTotals();
  const pins = useMemo(() => toPins(snapshot), [snapshot]);
  const countries = useMemo(() => toCountries(snapshot), [snapshot]);
  const pings = useMemo(() => toPings(live), [live]);

  const cards: { label: string; value: number | undefined; tone: string; tilt: string }[] = [
    { label: "people", value: totals?.people, tone: "bg-vermilion text-white", tilt: "-3deg" },
    { label: "wraps opened", value: totals?.wraps, tone: "bg-sun text-ink", tilt: "2deg" },
    { label: "countries", value: totals?.countries, tone: "bg-cobalt text-white", tilt: "-1.5deg" },
  ];

  return (
    <section aria-labelledby="live-heading" className="overflow-hidden border-y border-[var(--line)] bg-[var(--surface)]">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 sm:px-6 lg:grid-cols-[1fr_minmax(0,25rem)] lg:pt-20">
        <div className="relative order-last aspect-square w-full max-w-[36rem] justify-self-center lg:order-none">
          <Globe pins={pins} countries={countries} pings={pings} compact initial={{ lat: 5, lon: 20 }} />
        </div>
        <div>
          <p className="text-sm font-bold tracking-[0.14em] text-vermilion uppercase">
            {live && live.people > 0 ? `${live.people} unwrapping this minute` : "Live"}
          </p>
          <h2 id="live-heading" className="display mt-2 text-[clamp(44px,6.5vw,76px)] leading-[0.9]">
            The world is <span className="text-vermilion">unwrapping.</span>
          </h2>
          <p className="mt-4 text-lg text-[var(--muted)]">
            Every sticker on the globe is a city where someone has opened their wrap. Spin it.
          </p>
          <p className="mt-8 font-mono text-xs tracking-[0.14em] text-[var(--muted)] uppercase">All time</p>
          <div className="mt-3 flex flex-wrap gap-4">
            {cards.map((c) => (
              <div
                key={c.label}
                className={`w-32 rounded-2xl border-2 border-ink p-4 shadow-[4px_4px_0_#121110] ${c.tone}`}
                style={{ rotate: c.tilt }}
              >
                <div className="display text-5xl">{c.value === undefined ? "–" : c.value.toLocaleString("en")}</div>
                <div className="mt-1 text-sm font-semibold">{c.label}</div>
              </div>
            ))}
          </div>
          {snapshot?.sample && (
            <p className="mt-5 font-mono text-xs text-[var(--muted)]">Practice run: made-up wraps until analytics is on.</p>
          )}
          <Link
            href="/live"
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-full border-2 border-ink bg-[var(--fg)] px-6 font-semibold text-[var(--bg)] transition hover:-translate-y-0.5 hover:shadow-[4px_4px_0_var(--color-vermilion)]"
          >
            Watch it live <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      <TickerTape feed={live?.feed?.length ? live.feed : (snapshot?.feed ?? [])} className="mt-14 mb-10" />
    </section>
  );
}
