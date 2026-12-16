"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { KINDS, type Count, type FeedItem, type Range, type Snapshot } from "@/lib/activity/types";
import { Globe, type GlobePin, type GlobePing } from "./globe";
import { Flag, Persona } from "./persona";
import { ago, useActivity } from "./use-activity";

const RANGE_TABS: { range: Range; label: string }[] = [
  { range: "live", label: "Now" },
  { range: "day", label: "Today" },
  { range: "week", label: "Week" },
  { range: "month", label: "Month" },
  { range: "all", label: "All time" },
];

export function toPins(snapshot: Snapshot | null): GlobePin[] {
  return (snapshot?.places ?? []).map((p) => ({
    key: p.key,
    lat: p.lat,
    lon: p.lon,
    visitors: p.visitors,
    people: p.people,
    wraps: p.wraps,
    title: p.city ?? p.countryName ?? "Somewhere",
    country: p.country,
    countryName: p.countryName,
  }));
}

export function toCountries(snapshot: Snapshot | null): Record<string, number> {
  return Object.fromEntries((snapshot?.countries ?? []).map((c) => [c.key, c.count]));
}

export function toPings(snapshot: Snapshot | null): GlobePing[] {
  return (snapshot?.feed ?? []).flatMap((f) => (f.lat == null || f.lon == null ? [] : [{ id: f.id, lat: f.lat, lon: f.lon }]));
}

/**
 * The time, refreshed every 30 seconds so "6 minutes ago" stays true. Null until the page is
 * in the browser: a prerendered page can't know when it will be read.
 */
export function useNow(every = 30_000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, every);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [every]);
  return now;
}

const n = (value: number) => value.toLocaleString("en");

/** The sentence at the top, written for each range. */
function Headline({ snapshot, range }: { snapshot: Snapshot | null; range: Range }) {
  if (!snapshot) return <div className="h-[clamp(96px,11vw,150px)] max-w-3xl animate-pulse rounded-2xl bg-[var(--line)]" />;
  const people = snapshot.people;
  const big = (value: number) => <span className="text-vermilion">{n(value)}</span>;
  const who = people === 1 ? "person" : "people";
  const places = snapshot.countries.length;
  const where = places > 0 && (
    <>
      {" "}
      in {big(places)} {places === 1 ? "country" : "countries"}
    </>
  );
  const when = { live: "Right now", day: "Today", week: "This week", month: "This month", all: "So far" }[range];
  return (
    <h1 className="display max-w-4xl text-[clamp(40px,6.4vw,88px)] leading-[0.9]">
      {range === "live" ? (
        people === 0 ? (
          <>The world is between wraps.</>
        ) : (
          <>
            {when}, {big(people)} {who} {people === 1 ? "is" : "are"} opening their wrap{people === 1 ? "" : "s"}
            {where}.
          </>
        )
      ) : (
        <>
          {when}, {big(people)} {who} opened {big(snapshot.wraps)}
          {snapshot.truncated ? "+" : ""} {snapshot.wraps === 1 ? "wrap" : "wraps"}
          {where}.
        </>
      )}
    </h1>
  );
}

/** /live: the sentence, the globe on the table, the printed tallies, and the ticker tape. */
export function LiveBoard() {
  const [range, setRange] = useState<Range>("live");
  const { snapshot, error } = useActivity(range);
  // The globe carries every wrap ever started, whichever range is picked; the range drives the
  // headline, the tallies and the tape, and its newest wraps ping on the globe.
  const everyone = useActivity("all").snapshot;
  const pins = useMemo(() => toPins(everyone), [everyone]);
  const countries = useMemo(() => toCountries(everyone), [everyone]);
  const pings = useMemo(() => toPings(snapshot), [snapshot]);

  return (
    <>
      <section className="flex flex-col gap-6 pt-4 pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <OnAir range={range} />
          <div className="mt-4">
            <Headline snapshot={snapshot} range={range} />
          </div>
          {error && <p className="mt-3 font-mono text-sm text-vermilion">{error}</p>}
          {snapshot && range === "live" && snapshot.people === 0 && (
            <p className="mt-3 text-[var(--muted)]">Nobody in the last half hour. Today&apos;s tally is one tap away.</p>
          )}
        </div>
        <RangeTickets range={range} onChange={setRange} />
      </section>

      <section className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="relative min-h-[24rem] overflow-hidden rounded-[2rem] border-2 border-ink bg-[var(--surface)] bg-[radial-gradient(var(--line)_1px,transparent_1px)] [background-size:18px_18px] sm:min-h-[34rem] lg:h-[clamp(34rem,72vh,44rem)] lg:min-h-0">
          <Globe pins={pins} countries={countries} pings={pings} controls initial={{ lat: 8, lon: 22 }} />
        </div>
        <div className="grid content-start gap-6 sm:grid-cols-3 lg:grid-cols-1">
          <Tally title="Where" accent="vermilion" tilt="-1.2deg" items={snapshot?.countries ?? []} flag />
          <Tally title="Arrived via" accent="cobalt" tilt="0.8deg" items={snapshot?.sources ?? []} />
          <Tally title="On a" accent="sun" tilt="-0.6deg" items={snapshot?.devices ?? []} />
        </div>
      </section>

      <TickerTape feed={snapshot?.feed ?? []} />

      <p className="mt-4 mb-2 text-sm text-[var(--muted)]">
        {snapshot?.sample ? (
          <>
            <b className="text-[var(--fg)]">Practice run:</b> these are made-up wraps. Add PostHog to the deployment and real ones appear
            here.
          </>
        ) : (
          <>Counted anonymously with PostHog: a city, never a name. No cookies.</>
        )}
      </p>
    </>
  );
}

function OnAir({ range }: { range: Range }) {
  const live = range === "live";
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-md border-2 px-2.5 py-1 font-mono text-xs font-bold tracking-widest uppercase ${
        live ? "border-vermilion text-vermilion" : "border-[var(--fg)] text-[var(--fg)]"
      }`}
    >
      {live && <span className="size-2 animate-pulse rounded-full bg-vermilion" aria-hidden="true" />}
      {live ? "On air" : "The tally"}
    </span>
  );
}

/** The range picker: four tickets, the chosen one inked in. */
function RangeTickets({ range, onChange }: { range: Range; onChange: (r: Range) => void }) {
  return (
    <div role="tablist" aria-label="Time range" className="flex gap-2">
      {RANGE_TABS.map((tab) => {
        const selected = tab.range === range;
        return (
          <button
            key={tab.range}
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.range)}
            className={`h-12 rounded-lg border-2 border-ink px-4 font-display text-xl font-black tracking-tight transition ${
              selected
                ? "-translate-y-0.5 bg-ink text-paper shadow-[3px_3px_0_var(--color-vermilion)]"
                : "bg-[var(--surface)] text-[var(--fg)] hover:-translate-y-0.5 hover:shadow-[3px_3px_0_#121110]"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

const ACCENTS = {
  vermilion: { bar: "bg-vermilion", shadow: "shadow-[6px_6px_0_var(--color-vermilion)]" },
  cobalt: { bar: "bg-cobalt", shadow: "shadow-[6px_6px_0_var(--color-cobalt)]" },
  sun: { bar: "bg-sun", shadow: "shadow-[6px_6px_0_var(--color-sun)]" },
};

/** A printed card: a title and a short bar chart. */
function Tally({
  title,
  items,
  accent,
  tilt,
  flag = false,
}: {
  title: string;
  items: Count[];
  accent: keyof typeof ACCENTS;
  tilt: string;
  flag?: boolean;
}) {
  const top = items.slice(0, 5);
  const max = Math.max(1, ...top.map((i) => i.count));
  const rest = items.length - top.length;
  const style = ACCENTS[accent];
  return (
    <div className={`rounded-2xl border-2 border-ink bg-[var(--surface)] p-5 text-[var(--fg)] ${style.shadow}`} style={{ rotate: tilt }}>
      <h2 className="display text-3xl">{title}</h2>
      {top.length === 0 ? (
        <p className="mt-3 font-mono text-sm text-[var(--muted)]">nothing yet</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {top.map((item) => (
            <li key={item.key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2 font-semibold">
                  {flag && <Flag code={item.key} />}
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="font-mono text-xs tabular-nums">{n(item.count)}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-[var(--line)]">
                <div className={`h-2 rounded-full ${style.bar}`} style={{ width: `${Math.max(6, (item.count / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {rest > 0 && <p className="mt-3 font-mono text-xs text-[var(--muted)]">and {rest} more</p>}
    </div>
  );
}

/** The latest wraps, running past on a strip of ticker tape. */
export function TickerTape({ feed, className = "" }: { feed: FeedItem[]; className?: string }) {
  const now = useNow();
  if (feed.length === 0) return null;
  const items: ReactNode[] = feed.map((f) => (
    <span key={f.id} className="flex shrink-0 items-center gap-2.5 px-6">
      <span className="block overflow-hidden rounded-[5px] border border-paper/40">
        <Persona seed={f.visitor} size={18} />
      </span>
      <Flag code={f.country} />
      <b>{f.city ?? f.countryName ?? "Somewhere"}</b>
      <span className="text-paper/70">{KINDS[f.kind]}</span>
      {now !== null && <span className="font-mono text-xs text-sun">{ago(f.at, now)}</span>}
      <span className="pl-4 text-vermilion" aria-hidden="true">
        ✦
      </span>
    </span>
  ));
  return (
    <div
      className={`relative mt-10 -rotate-1 overflow-hidden border-y-2 border-ink bg-ink py-3 text-paper ${className}`}
      aria-label="Latest wraps"
      role="marquee"
    >
      <div className="marquee flex w-max">
        <div className="flex">{items}</div>
        <div className="flex" aria-hidden="true">
          {items}
        </div>
      </div>
    </div>
  );
}
