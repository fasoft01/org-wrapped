/**
 * Builds src/lib/activity/timezones.json: IANA time zone → [ISO country, latitude, longitude],
 * from tzdata's zone.tab (one zone per country it covers, with its main city's position) and
 * "backward" (old names, such as Asia/Calcutta, that browsers still report). The output is
 * committed; rerun when tzdata changes:
 *
 *   curl -sSfLO https://data.iana.org/time-zones/tzdata-latest.tar.gz
 *   tar -xzf tzdata-latest.tar.gz zone.tab backward version
 *   node scripts/build-timezones.mjs <folder with zone.tab and backward>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? ".";
const lines = (file) =>
  readFileSync(join(dir, file), "utf8")
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("#"));

/** ISO 6709 "±DDMM±DDDMM" or "±DDMMSS±DDDMMSS" → decimal degrees, to 2 places. */
function coordinates(iso) {
  const [, lat, lon] = /^([+-]\d+)([+-]\d+)$/.exec(iso);
  const decimal = (part, degreeDigits) => {
    const sign = part[0] === "-" ? -1 : 1;
    const digits = part.slice(1);
    const deg = Number(digits.slice(0, degreeDigits));
    const min = Number(digits.slice(degreeDigits, degreeDigits + 2));
    const sec = Number(digits.slice(degreeDigits + 2) || 0);
    return Math.round(sign * (deg + min / 60 + sec / 3600) * 100) / 100;
  };
  return [decimal(lat, 2), decimal(lon, 3)];
}

const zones = {};
for (const line of lines("zone.tab")) {
  const [country, coords, zone] = line.split("\t");
  zones[zone] = [country, ...coordinates(coords)];
}
let links = 0;
for (const line of lines("backward")) {
  const [kind, target, name] = line.split(/\t+/);
  if (kind !== "Link" || zones[name] || !zones[target]) continue;
  zones[name] = zones[target];
  links++;
}

const version = readFileSync(join(dir, "version"), "utf8").trim();
const sorted = Object.fromEntries(Object.entries(zones).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync("src/lib/activity/timezones.json", JSON.stringify({ version, zones: sorted }) + "\n");
console.log(`tzdata ${version}: ${Object.keys(sorted).length} zones (${links} old names)`);
