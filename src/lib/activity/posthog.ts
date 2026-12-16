import "server-only";
import { locate } from "./timezone";
import { RANGES, isKind, type ActivityEvent, type Device, type Range, type Totals } from "./types";

/**
 * PostHog, reached only from this server: the browser never loads PostHog's script, so the
 * site's Content-Security-Policy stays "self" only and ad blockers don't skew the counts.
 *
 *   POSTHOG_KEY           project API key (phc_…), to send events
 *   POSTHOG_HOST          ingestion host, default https://us.i.posthog.com (EU: https://eu.i.posthog.com)
 *   POSTHOG_API_KEY       personal API key (phx_…) with only the query:read scope, to read them back
 *   POSTHOG_PROJECT_ID    the project's number, from its settings page
 */
export interface PostHogConfig {
  key: string;
  ingestHost: string;
  apiKey: string;
  projectId: string;
  /** The app host serving the query API: us.i.posthog.com → us.posthog.com. */
  apiHost: string;
}

export const EVENT = "wrap_started";

export function posthogConfig(env: Record<string, string | undefined> = process.env): PostHogConfig | null {
  const key = env.POSTHOG_KEY?.trim();
  const apiKey = env.POSTHOG_API_KEY?.trim();
  const projectId = env.POSTHOG_PROJECT_ID?.trim();
  if (!key || !apiKey || !projectId || !/^\d+$/.test(projectId)) return null;
  const ingestHost = (env.POSTHOG_HOST?.trim() || "https://us.i.posthog.com").replace(/\/+$/, "");
  const apiHost = ingestHost.replace(/^(https?:\/\/[a-z]+)\.i\.posthog\.com$/i, "$1.posthog.com");
  return { key, ingestHost, apiKey, projectId, apiHost };
}

/** Sends one event. $ip lets PostHog's GeoIP find the visitor's city; no person profile is made. */
export async function capture(
  config: PostHogConfig,
  visitor: string,
  props: { kind: string; device: Device; source: string; ip: string; timeZone?: string | null },
): Promise<void> {
  const response = await fetch(`${config.ingestHost}/i/v0/e/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: config.key,
      event: EVENT,
      distinct_id: visitor,
      timestamp: new Date().toISOString(),
      properties: {
        kind: props.kind,
        device: props.device,
        source: props.source,
        time_zone: props.timeZone ?? null,
        $ip: props.ip,
        $process_person_profile: false,
        $lib: "org-wrapped-server",
      },
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error(`PostHog capture answered ${response.status}${await reason(response)}`);
}

/** PostHog's own explanation of a refusal ("detail"), for the server log. It never echoes keys. */
async function reason(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { detail?: unknown; code?: unknown } | null;
  const detail = typeof body?.detail === "string" ? body.detail.slice(0, 300) : "";
  const code = typeof body?.code === "string" ? body.code : "";
  return detail || code ? `: ${[code, detail].filter(Boolean).join(" - ")}` : "";
}

export const QUERY_LIMIT = 10_000;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const DEVICES: Device[] = ["Phone", "Tablet", "Desktop"];

/** The range's wrap_started events, newest first, read with HogQL. */
export async function queryEvents(config: PostHogConfig, range: Range): Promise<{ events: ActivityEvent[]; truncated: boolean }> {
  const minutes = RANGES[range].minutes;
  const since = minutes === null ? "" : ` AND timestamp > now() - toIntervalMinute(${minutes})`;
  const query = `
    SELECT timestamp, distinct_id, properties.kind, properties.device, properties.source,
           properties.$geoip_city_name, properties.$geoip_country_code, properties.$geoip_country_name,
           properties.$geoip_latitude, properties.$geoip_longitude, properties.time_zone
    FROM events
    WHERE event = '${EVENT}'${since}
    ORDER BY timestamp DESC
    LIMIT ${QUERY_LIMIT}`;
  const response = await fetch(`${config.apiHost}/api/projects/${config.projectId}/query/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query }, name: "org-wrapped live globe" }),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const rows = await hogqlRows(response);
  const events = rows.flatMap((row): ActivityEvent[] => {
    const [at, visitor, kind, device, source, city, country, countryName, lat, lon, zone] = row;
    const when = str(at);
    const who = str(visitor);
    if (!when || !who || !isKind(kind)) return [];
    return [
      {
        at: new Date(when).toISOString(),
        // Only a fragment of the hash leaves the server: enough to tell avatars apart.
        visitor: who.slice(-12),
        kind,
        device: DEVICES.includes(device as Device) ? (device as Device) : "Desktop",
        source: str(source) ?? "Direct",
        ...locate(
          { city: str(city), country: str(country)?.toUpperCase() ?? null, countryName: str(countryName), lat: num(lat), lon: num(lon) },
          str(zone),
        ),
      },
    ];
  });
  return { events, truncated: rows.length >= QUERY_LIMIT };
}

/** Every wrap_started ever, counted by PostHog rather than read back event by event. */
export async function queryTotals(config: PostHogConfig): Promise<Omit<Totals, "sample" | "generatedAt">> {
  const query = `
    SELECT count(), uniq(distinct_id), uniqIf(properties.$geoip_country_code, notEmpty(properties.$geoip_country_code))
    FROM events
    WHERE event = '${EVENT}'`;
  const response = await fetch(`${config.apiHost}/api/projects/${config.projectId}/query/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query }, name: "org-wrapped all-time totals" }),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const [wraps, people, countries] = (await hogqlRows(response))[0] ?? [];
  return { wraps: num(wraps) ?? 0, people: num(people) ?? 0, countries: num(countries) ?? 0 };
}

async function hogqlRows(response: Response): Promise<unknown[][]> {
  if (!response.ok) throw new Error(`PostHog query answered ${response.status}${await reason(response)}`);
  const body = (await response.json()) as { results?: unknown[][] };
  return Array.isArray(body.results) ? body.results : [];
}
