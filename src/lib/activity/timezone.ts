import table from "./timezones.json";

const ZONES = table.zones as unknown as Record<string, [string, number, number]>;

export interface Located {
  city: string | null;
  country: string | null;
  countryName: string | null;
  lat: number | null;
  lon: number | null;
}

/** A time zone the browser could report, as tzdata knows it. Anything else is ignored. */
export const isKnownTimeZone = (zone: unknown): zone is string => typeof zone === "string" && Object.hasOwn(ZONES, zone);

const names = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (code: string) => {
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
};

/**
 * Where a wrap happened, from two hints that fail differently.
 *
 * GeoIP knows the network, not the person: many providers register their addresses, or hand
 * traffic to the internet, in another country (a lot of Zimbabwe shows up as Johannesburg).
 * The device's time zone is set for where its owner lives, and browsers report it without
 * asking. So when the two disagree on the country, the time zone wins, pinned at its main city
 * and labelled by country only; when they agree, GeoIP's city stays, as it's the finer of the two.
 */
export function locate(geo: Located, zone: string | null | undefined): Located {
  const hint = zone && isKnownTimeZone(zone) ? ZONES[zone] : null;
  if (!hint) return geo;
  const [country, lat, lon] = hint;
  if (geo.country === country && geo.lat != null && geo.lon != null) return geo;
  return { city: null, country, countryName: countryName(country), lat, lon };
}
