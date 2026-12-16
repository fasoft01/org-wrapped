import "server-only";
import { posthogConfig, queryEvents, queryTotals } from "./posthog";
import { sampleEvents } from "./sample";
import { summarize } from "./summarize";
import type { Range, Snapshot, Totals } from "./types";

/**
 * An anonymous visitor id: a hash of the connection and browser that changes every UTC day,
 * salted with a server secret. No cookie, nothing stored on the device, and it can't be
 * turned back into an IP address.
 */
export async function anonymousVisitor(ip: string, userAgent: string, now = new Date()): Promise<string> {
  const salt = process.env.SESSION_SECRET ?? process.env.POSTHOG_KEY ?? "org-wrapped";
  const day = now.toISOString().slice(0, 10);
  const data = new TextEncoder().encode(`org-wrapped/visitor\u0000${salt}\u0000${day}\u0000${ip}\u0000${userAgent}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return `v_${Array.from(digest.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** How long one PostHog answer is reused: everyone polling shares one query. */
const TTL_MS: Record<Range, number> = { live: 15_000, day: 60_000, week: 5 * 60_000, month: 10 * 60_000, all: 10 * 60_000 };

interface Entry {
  value: Promise<Snapshot>;
  expires: number;
  /** The last answer that worked, served if PostHog has a bad moment. */
  good?: Snapshot;
}
const snapshots = new Map<Range, Entry>();

export async function getSnapshot(range: Range, now = new Date()): Promise<Snapshot> {
  const config = posthogConfig();
  if (!config) return summarize(sampleEvents(range, now), range, { sample: true, truncated: false, now });

  const hit = snapshots.get(range);
  if (hit && hit.expires > now.getTime()) return hit.value;

  const entry: Entry = {
    expires: now.getTime() + TTL_MS[range],
    good: hit?.good,
    value: queryEvents(config, range).then(
      ({ events, truncated }) => {
        const snapshot = summarize(events, range, { sample: false, truncated, now: new Date() });
        entry.good = snapshot;
        return snapshot;
      },
      (error: unknown) => {
        // Try again soon rather than caching the failure for the whole TTL.
        entry.expires = Date.now() + 5_000;
        if (entry.good) return entry.good;
        throw error;
      },
    ),
  };
  snapshots.set(range, entry);
  return entry.value;
}

const TOTALS_TTL_MS = 5 * 60_000;
let totals: { value: Promise<Totals>; expires: number; good?: Totals } | undefined;

/** All-time counts for the landing page, one PostHog query shared by everyone for five minutes. */
export async function getTotals(now = new Date()): Promise<Totals> {
  const config = posthogConfig();
  if (!config) {
    const month = summarize(sampleEvents("month", now), "month", { sample: true, truncated: false, now });
    return { sample: true, generatedAt: now.toISOString(), wraps: month.wraps, people: month.people, countries: month.countries.length };
  }
  if (totals && totals.expires > now.getTime()) return totals.value;

  const entry: NonNullable<typeof totals> = {
    expires: now.getTime() + TOTALS_TTL_MS,
    good: totals?.good,
    value: queryTotals(config).then(
      (counts) => (entry.good = { sample: false, generatedAt: new Date().toISOString(), ...counts }),
      (error: unknown) => {
        entry.expires = Date.now() + 5_000;
        if (entry.good) return entry.good;
        throw error;
      },
    ),
  };
  totals = entry;
  return entry.value;
}
