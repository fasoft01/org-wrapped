/**
 * Builds public/globe/land.json: the dots the live globe draws, one per patch of land,
 * each tagged with its country. Run it after changing the spacing; the output is committed,
 * so the app needs none of these packages at runtime.
 *
 *   node scripts/build-globe-dots.mjs
 *
 * Output: { spacing, countries: [[ISO alpha-2, name], ...], dots: [lat*10, lon*10, countryIndex, ...] }
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoBounds, geoContains } from "d3-geo";
import countriesLib from "i18n-iso-countries";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const atlas = require("world-atlas/countries-50m.json");

const SPACING = 1.1; // degrees between dots, north-south; east-west widens toward the poles

// Places the atlas draws without an ISO number, folded into the code a GeoIP lookup reports for them.
const NO_ISO_NUMBER = { Kosovo: "XK", Somaliland: "SO", "N. Cyprus": "CY", "Indian Ocean Ter.": "AU", "Siachen Glacier": "IN" };

const shapes = feature(atlas, atlas.objects.countries).features;
const countries = [];
const index = new Map();
const tagged = shapes.map((shape) => {
  const alpha2 = shape.id ? countriesLib.numericToAlpha2(String(shape.id).padStart(3, "0")) : undefined;
  const code = alpha2 ?? NO_ISO_NUMBER[shape.properties.name] ?? shape.properties.name;
  if (!index.has(code)) {
    index.set(code, countries.length);
    countries.push([code, shape.properties.name]);
  }
  return { shape, at: index.get(code), bounds: geoBounds(shape) };
});

/** A cheap test first: geoBounds' box (west > east when the shape crosses the antimeridian). */
function inBounds([[west, south], [east, north]], lon, lat) {
  if (lat < south || lat > north) return false;
  return west <= east ? lon >= west && lon <= east : lon >= west || lon <= east;
}

const dots = [];
for (let lat = -58; lat <= 84; lat += SPACING) {
  const step = SPACING / Math.max(0.12, Math.cos((lat * Math.PI) / 180));
  // Offset every other row by half a step, so the dots sit in a honeycomb rather than a grid.
  const row = Math.round((lat + 58) / SPACING);
  for (let lon = -180 + (row % 2) * (step / 2); lon < 180; lon += step) {
    const hit = tagged.find(({ shape, bounds }) => inBounds(bounds, lon, lat) && geoContains(shape, [lon, lat]));
    if (hit) dots.push(Math.round(lat * 10), Math.round(lon * 10), hit.at);
  }
}

mkdirSync("public/globe", { recursive: true });
writeFileSync("public/globe/land.json", JSON.stringify({ spacing: SPACING, countries, dots }));
console.log(`${dots.length / 3} dots, ${countries.length} countries`);
