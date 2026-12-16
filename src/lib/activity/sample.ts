import { RANGES, type ActivityEvent, type Device, type Kind, type Range } from "./types";

/** Cities the sample spreads across: [city, ISO code, country, lat, lon, weight]. */
const CITIES: [string, string, string, number, number, number][] = [
  ["Harare", "ZW", "Zimbabwe", -17.83, 31.05, 9],
  ["Bulawayo", "ZW", "Zimbabwe", -20.15, 28.58, 4],
  ["Johannesburg", "ZA", "South Africa", -26.2, 28.05, 6],
  ["Cape Town", "ZA", "South Africa", -33.92, 18.42, 4],
  ["Lagos", "NG", "Nigeria", 6.52, 3.38, 6],
  ["Nairobi", "KE", "Kenya", -1.29, 36.82, 5],
  ["Accra", "GH", "Ghana", 5.6, -0.19, 3],
  ["Cairo", "EG", "Egypt", 30.04, 31.24, 3],
  ["Bengaluru", "IN", "India", 12.97, 77.59, 8],
  ["Mumbai", "IN", "India", 19.08, 72.88, 5],
  ["Delhi", "IN", "India", 28.61, 77.21, 4],
  ["London", "GB", "United Kingdom", 51.51, -0.13, 6],
  ["Berlin", "DE", "Germany", 52.52, 13.4, 5],
  ["Amsterdam", "NL", "Netherlands", 52.37, 4.9, 3],
  ["Paris", "FR", "France", 48.86, 2.35, 3],
  ["Lisbon", "PT", "Portugal", 38.72, -9.14, 2],
  ["Warsaw", "PL", "Poland", 52.23, 21.01, 2],
  ["San Francisco", "US", "United States", 37.77, -122.42, 7],
  ["New York", "US", "United States", 40.71, -74.01, 6],
  ["Austin", "US", "United States", 30.27, -97.74, 3],
  ["Toronto", "CA", "Canada", 43.65, -79.38, 4],
  ["São Paulo", "BR", "Brazil", -23.55, -46.63, 5],
  ["Buenos Aires", "AR", "Argentina", -34.6, -58.38, 3],
  ["Mexico City", "MX", "Mexico", 19.43, -99.13, 3],
  ["Tokyo", "JP", "Japan", 35.68, 139.69, 4],
  ["Seoul", "KR", "South Korea", 37.57, 126.98, 3],
  ["Singapore", "SG", "Singapore", 1.35, 103.82, 3],
  ["Jakarta", "ID", "Indonesia", -6.21, 106.85, 4],
  ["Manila", "PH", "Philippines", 14.6, 120.98, 3],
  ["Sydney", "AU", "Australia", -33.87, 151.21, 3],
  ["Antananarivo", "MG", "Madagascar", -18.88, 47.51, 2],
  ["Dubai", "AE", "United Arab Emirates", 25.2, 55.27, 2],
];
const SOURCES = ["Direct", "Direct", "Direct", "GitHub", "GitHub", "X", "LinkedIn", "Google", "WhatsApp", "Reddit", "Hacker News"];
const DEVICES: Device[] = ["Desktop", "Desktop", "Desktop", "Phone", "Phone", "Tablet"];
const KINDS: Kind[] = ["year", "year", "year", "year", "member", "project", "versus", "demo", "demo"];
const PER_RANGE: Record<Range, number> = { live: 14, day: 160, week: 900, month: 3200, all: 5200 };

/** A small seeded generator, so the sample doesn't jump around between polls. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(rand: () => number, items: T[]) => items[Math.floor(rand() * items.length)];

/**
 * Made-up activity for a deployment without analytics, so the page shows what it will
 * look like. Stable within a minute; clearly flagged as a sample wherever it's shown.
 */
export function sampleEvents(range: Range, now: Date): ActivityEvent[] {
  const minute = Math.floor(now.getTime() / 60_000);
  const rand = rng(minute * 7 + range.length);
  const totalWeight = CITIES.reduce((sum, c) => sum + c[5], 0);
  const span = (RANGES[range].minutes ?? 90 * 24 * 60) * 60_000;
  const count = PER_RANGE[range];
  const visitors = Math.max(6, Math.round(count * 0.7));
  return Array.from({ length: count }, () => {
    let roll = rand() * totalWeight;
    const city = CITIES.find((c) => (roll -= c[5]) <= 0) ?? CITIES[0];
    const jitter = () => (rand() - 0.5) * 0.4;
    return {
      at: new Date(now.getTime() - Math.pow(rand(), 1.6) * span).toISOString(),
      visitor: `sample${Math.floor(rand() * visitors).toString(36)}${city[1]}`,
      kind: pick(rand, KINDS),
      device: pick(rand, DEVICES),
      source: pick(rand, SOURCES),
      city: city[0],
      country: city[1],
      countryName: city[2],
      lat: city[3] + jitter(),
      lon: city[4] + jitter(),
    };
  });
}
