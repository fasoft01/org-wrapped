/**
 * The live globe's data: who started a wrap, roughly where, and how they arrived.
 * Nobody is named. A visitor is a daily-rotating hash of their connection, and a
 * place is the city their IP address resolves to.
 */

export const RANGES = {
  live: { label: "Live", minutes: 30 },
  day: { label: "24 hours", minutes: 24 * 60 },
  week: { label: "7 days", minutes: 7 * 24 * 60 },
  month: { label: "30 days", minutes: 30 * 24 * 60 },
  // Every wrap ever started: what the globe shows by default, so it carries everyone who has come by.
  all: { label: "All time", minutes: null },
} as const;
export type Range = keyof typeof RANGES;
export const isRange = (value: unknown): value is Range => typeof value === "string" && value in RANGES;

/** What was opened. Never which person or organization: only the kind of wrap. */
export const KINDS = {
  year: "unwrapped their year",
  member: "unwrapped a teammate's year",
  project: "unwrapped a project",
  versus: "started a head-to-head",
  demo: "played the demo wrap",
} as const;
export type Kind = keyof typeof KINDS;
export const isKind = (value: unknown): value is Kind => typeof value === "string" && value in KINDS;

export type Device = "Phone" | "Tablet" | "Desktop";

/** One wrap started, as stored. */
export interface ActivityEvent {
  at: string;
  visitor: string;
  kind: Kind;
  device: Device;
  source: string;
  city: string | null;
  /** ISO 3166-1 alpha-2. */
  country: string | null;
  countryName: string | null;
  lat: number | null;
  lon: number | null;
}

export interface Count {
  key: string;
  label: string;
  count: number;
}

/** Everyone seen in one city. */
export interface Place {
  key: string;
  lat: number;
  lon: number;
  city: string | null;
  country: string | null;
  countryName: string | null;
  /** Visitor hashes, most recent first, for their avatars. */
  visitors: string[];
  people: number;
  wraps: number;
  lastAt: string;
}

export interface FeedItem {
  id: string;
  at: string;
  visitor: string;
  kind: Kind;
  city: string | null;
  country: string | null;
  countryName: string | null;
  lat: number | null;
  lon: number | null;
}

/** Everything since the first wrap: counts only, for the landing page's cards. */
export interface Totals {
  sample: boolean;
  generatedAt: string;
  wraps: number;
  /** Distinct visitor ids. One id lasts a UTC day, so someone back on another day counts again. */
  people: number;
  countries: number;
}

export interface Snapshot {
  range: Range;
  /** Made-up data, shown while analytics isn't connected. */
  sample: boolean;
  generatedAt: string;
  wraps: number;
  people: number;
  /** More events than one query returns: totals are a lower bound. */
  truncated: boolean;
  countries: Count[];
  sources: Count[];
  devices: Count[];
  places: Place[];
  feed: FeedItem[];
}
