"use client";

import { useEffect, useMemo, useState } from "react";
import { KINDS, RANGES, type Count, type FeedItem, type Range, type Snapshot } from "@/lib/activity/types";
import { Globe, type GlobePin, type GlobePing } from "./globe";
import { Flag, Persona } from "./persona";
import { ago, useActivity } from "./use-activity";

const RANGE_ORDER: Range[] = ["live", "day", "week", "month"];
const KICKER: Record<Range, string> = {
  live: "Live, right now",
  day: "In the last 24 hours",
  week: "In the last 7 days",
  month: "In the last 30 days",
};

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

/** The full live page: the numbers on the left, the globe on the right. */
export function LiveBoard() {
  const [range, setRange] = useState<Range>("live");
  const { snapshot, error } = useActivity(range);
  const pins = useMemo(() => toPins(snapshot), [snapshot]);
  const countries = useMemo(() => toCountries(snapshot), [snapshot]);
  const pings = useMemo(() => toPings(snapshot), [snapshot]);

  return (
    <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[minmax(0,27rem)_1fr]">
      <aside className="relative z-10 flex flex-col gap-4">
        <RangeTabs range={range} onChange={setRange} />
        <SummaryCard snapshot={snapshot} range={range} error={error} />
        <ActivityTicker feed={snapshot?.feed ?? []} live={range === "live"} />
        <Credit sample={snapshot?.sample ?? false} />
      </aside>
      <section aria-label="Globe" className="relative order-first -mx-4 min-h-[24rem] sm:mx-0 sm:min-h-[30rem] lg:order-none lg:min-h-0">
        <Globe pins={pins} countries={countries} pings={pings} controls />
      </section>
    </div>
  );
}

function RangeTabs({ range, onChange }: { range: Range; onChange: (r: Range) => void }) {
  return (
    <div role="tablist" aria-label="Time range" className="flex w-max gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1.5">
      {RANGE_ORDER.map((r) => {
        const selected = r === range;
        return (
          <button
            key={r}
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(r)}
            className={`flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${
              selected ? "bg-vermilion text-white shadow-[0_6px_24px_rgba(255,74,28,0.35)]" : "text-paper/60 hover:text-paper"
            }`}
          >
            {r === "live" && <LiveDot on={selected} />}
            {RANGES[r].label}
          </button>
        );
      })}
    </div>
  );
}

function LiveDot({ on = true, className = "" }: { on?: boolean; className?: string }) {
  return (
    <span className={`relative grid size-2.5 place-items-center ${className}`} aria-hidden="true">
      {on && <span className="absolute inset-0 animate-ping rounded-full bg-current opacity-70" />}
      <span className="relative size-2.5 rounded-full bg-current" />
    </span>
  );
}

function SummaryCard({ snapshot, range, error }: { snapshot: Snapshot | null; range: Range; error: string | null }) {
  const people = snapshot?.people ?? 0;
  const plural = people === 1 ? "developer" : "developers";
  return (
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.035] backdrop-blur">
      <div className="p-6">
        <p className="font-mono text-xs font-bold tracking-[0.2em] text-sun uppercase">{KICKER[range]}</p>
        {snapshot ? (
          <h1 className="display mt-3 text-[clamp(34px,4.2vw,46px)] leading-[0.95]">
            {range === "live" && <LiveDot className="mr-3 inline-grid align-middle text-[#3ddc84]" />}
            <span className="text-vermilion">{people.toLocaleString("en")}</span> {plural} {range === "live" ? "unwrapping" : "unwrapped"}
            {range !== "live" && (
              <span className="mt-2 block font-sans text-base font-normal tracking-normal text-paper/60">
                {snapshot.wraps.toLocaleString("en")}
                {snapshot.truncated ? "+" : ""} {snapshot.wraps === 1 ? "wrap" : "wraps"} opened in {snapshot.countries.length}{" "}
                {snapshot.countries.length === 1 ? "country" : "countries"}
              </span>
            )}
          </h1>
        ) : (
          <div className="mt-3 h-[88px] animate-pulse rounded-xl bg-white/5" />
        )}
        {error && <p className="mt-3 text-sm text-sun">{error}</p>}
        {snapshot && range === "live" && people === 0 && (
          <p className="mt-3 text-sm text-paper/60">Quiet this half hour. Switch to 24 hours to see who came by today.</p>
        )}
      </div>
      <div className="space-y-5 border-t border-white/10 p-6">
        <Chips title="Countries" items={snapshot?.countries ?? []} flag />
        <Chips title="Came from" items={snapshot?.sources ?? []} />
        <Chips title="Devices" items={snapshot?.devices ?? []} />
      </div>
    </div>
  );
}

function Chips({ title, items, flag = false }: { title: string; items: Count[]; flag?: boolean }) {
  const [open, setOpen] = useState(false);
  const limit = 3;
  const shown = open ? items : items.slice(0, limit);
  return (
    <div>
      <p className="font-mono text-[11px] font-bold tracking-[0.2em] text-paper/45 uppercase">{title}</p>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-paper/35">Nothing yet</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {shown.map((item) => (
            <li key={item.key} className="flex h-9 items-center gap-2 rounded-xl bg-white/[0.06] px-3 text-sm font-semibold">
              {flag && <Flag code={item.key} className="text-base" />}
              <span className="max-w-40 truncate">{item.label}</span>
              <span className="font-normal text-paper/50">{item.count.toLocaleString("en")}</span>
            </li>
          ))}
          {items.length > limit && (
            <li>
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                className="h-9 rounded-xl bg-white/[0.06] px-3 text-sm font-bold text-sun transition hover:bg-white/10"
              >
                {open ? "Less" : `+${items.length - limit}`}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** One line at a time from the latest activity, cycling. */
function ActivityTicker({ feed, live }: { feed: FeedItem[]; live: boolean }) {
  const now = useNow();
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (feed.length < 2) return;
    const id = setInterval(() => setIndex((i) => i + 1), 4500);
    return () => clearInterval(id);
  }, [feed.length]);
  if (feed.length === 0) return null;
  const item = feed[index % feed.length];
  const where = item.city ?? item.countryName;
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4 backdrop-blur" aria-live={live ? "polite" : "off"}>
      <div key={item.id} className="flex animate-fade items-center gap-3">
        <span className="relative shrink-0">
          <span className="block overflow-hidden rounded-full ring-2 ring-white/10">
            <Persona seed={item.visitor} size={40} />
          </span>
          <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-night text-xs">
            <Flag code={item.country} />
          </span>
        </span>
        <p className="leading-snug">
          <b>A developer</b>
          <span className="text-paper/60">
            {where ? ` from ${where}` : ""} {KINDS[item.kind]}
          </span>
          <span className="block text-sm text-paper/40">{now === null ? "\u00a0" : ago(item.at, now)}</span>
        </p>
      </div>
    </div>
  );
}

function Credit({ sample }: { sample: boolean }) {
  return (
    <div className="mt-auto flex flex-wrap items-center gap-3 text-sm text-paper/50">
      {sample ? (
        <span className="rounded-full border border-sun/30 bg-sun/10 px-4 py-2 text-sun">
          Sample data. Connect PostHog to show real visitors.
        </span>
      ) : (
        <a
          href="https://posthog.com"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 hover:border-white/30 hover:text-paper"
        >
          Live data by <b className="text-paper">PostHog</b> ↗
        </a>
      )}
      <span>Anonymous: no names, no cookies, city-level only.</span>
    </div>
  );
}
