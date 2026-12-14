import type { ActivityEvent, Count, FeedItem, Place, Range, Snapshot } from "./types";

const FEED_SIZE = 12;
const AVATARS_PER_PLACE = 6;

/** Counts of distinct visitors per label, largest first. */
function countPeople(events: ActivityEvent[], keyOf: (e: ActivityEvent) => [string, string] | null): Count[] {
  const people = new Map<string, { label: string; visitors: Set<string> }>();
  for (const e of events) {
    const kv = keyOf(e);
    if (!kv) continue;
    const entry = people.get(kv[0]) ?? { label: kv[1], visitors: new Set<string>() };
    entry.visitors.add(e.visitor);
    people.set(kv[0], entry);
  }
  return [...people]
    .map(([key, { label, visitors }]) => ({ key, label, count: visitors.size }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function withoutSeen(place: Place & { seen: Set<string> }): Place {
  const { seen, ...rest } = place;
  void seen;
  return rest;
}

/** Rounded so two cities a few hundred metres apart in GeoIP data land on one pin. */
const coord = (n: number) => Math.round(n * 100) / 100;

/**
 * Turns raw events (newest first) into what the globe shows. Pure, so the same
 * rules apply to live data and the sample.
 */
export function summarize(events: ActivityEvent[], range: Range, opts: { sample: boolean; truncated: boolean; now: Date }): Snapshot {
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));

  const places = new Map<string, Place & { seen: Set<string> }>();
  for (const e of sorted) {
    if (e.lat == null || e.lon == null || !Number.isFinite(e.lat) || !Number.isFinite(e.lon)) continue;
    const key = `${e.country ?? "??"}:${e.city ?? `${coord(e.lat)},${coord(e.lon)}`}`;
    let place = places.get(key);
    if (!place) {
      place = {
        key,
        lat: coord(e.lat),
        lon: coord(e.lon),
        city: e.city,
        country: e.country,
        countryName: e.countryName,
        visitors: [],
        people: 0,
        wraps: 0,
        lastAt: e.at,
        seen: new Set(),
      };
      places.set(key, place);
    }
    place.wraps += 1;
    if (!place.seen.has(e.visitor)) {
      place.seen.add(e.visitor);
      place.people += 1;
      if (place.visitors.length < AVATARS_PER_PLACE) place.visitors.push(e.visitor);
    }
  }

  const feed: FeedItem[] = sorted.slice(0, FEED_SIZE).map((e, i) => ({
    id: `${e.at}:${e.visitor}:${i}`,
    at: e.at,
    visitor: e.visitor,
    kind: e.kind,
    city: e.city,
    country: e.country,
    countryName: e.countryName,
    lat: e.lat,
    lon: e.lon,
  }));

  return {
    range,
    sample: opts.sample,
    generatedAt: opts.now.toISOString(),
    wraps: sorted.length,
    people: new Set(sorted.map((e) => e.visitor)).size,
    truncated: opts.truncated,
    countries: countPeople(sorted, (e) => (e.country ? [e.country, e.countryName ?? e.country] : null)),
    sources: countPeople(sorted, (e) => [e.source, e.source]),
    devices: countPeople(sorted, (e) => [e.device, e.device]),
    places: [...places.values()].map(withoutSeen).sort((a, b) => b.people - a.people),
    feed,
  };
}
