import "server-only";
import { posthogConfig, queryEvents } from "./posthog";
import { sampleEvents } from "./sample";
import { summarize } from "./summarize";
import type { Range, Snapshot } from "./types";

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
const TTL_MS: Record<Range, number> = { live: 15_000, day: 60_000, week: 5 * 60_000, month: 10 * 60_000 };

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
