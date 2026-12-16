"use client";

import { useEffect, useState } from "react";
import type { Range, Snapshot, Totals } from "@/lib/activity/types";

const POLL_MS: Record<Range, number> = { live: 20_000, day: 60_000, week: 120_000, month: 300_000, all: 300_000 };

/** The globe's data for a range, refreshed while the tab is visible. */
export function useActivity(range: Range) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;

    const load = async () => {
      clearTimeout(timer);
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      try {
        const response = await fetch(`/api/activity?range=${range}`, { signal: controller.signal });
        const body = (await response.json()) as Snapshot | { error: string };
        if (!alive) return;
        if ("error" in body) setError(body.error);
        else {
          setSnapshot(body);
          setError(null);
        }
      } catch (e) {
        if (!alive || (e instanceof DOMException && e.name === "AbortError")) return;
        setError("Couldn't reach the server. Retrying…");
      }
      if (alive) timer = setTimeout(load, POLL_MS[range]);
    };

    const onVisible = () => {
      if (!document.hidden) void load();
    };
    void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [range]);

  // A snapshot for another range is stale the moment the range changes.
  return { snapshot: snapshot?.range === range ? snapshot : null, error };
}

/** "just now", "6 minutes ago", "3 hours ago", "2 days ago". */
export function ago(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** All-time counts, loaded once and refreshed every five minutes while the tab is visible. */
export function useTotals() {
  const [totals, setTotals] = useState<Totals | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      clearTimeout(timer);
      if (document.hidden) return;
      try {
        const body = (await (await fetch("/api/activity/totals")).json()) as Totals | { error: string };
        if (alive && !("error" in body)) setTotals(body);
      } catch {
        // Keep the last numbers; the next poll tries again.
      }
      if (alive) timer = setTimeout(load, 5 * 60_000);
    };
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return totals;
}
