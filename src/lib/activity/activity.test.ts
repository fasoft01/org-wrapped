import { describe, expect, it } from "vitest";
import { deviceOf, isBot, sourceOf } from "./classify";
import { sampleEvents } from "./sample";
import { summarize } from "./summarize";
import { kindOfPath } from "./track";
import type { ActivityEvent } from "./types";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const ANDROID_PHONE = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
const ANDROID_TABLET = "Mozilla/5.0 (Linux; Android 15; SM-X910) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

describe("classify", () => {
  it("tells phones, tablets and desktops apart", () => {
    expect(deviceOf(IPHONE)).toBe("Phone");
    expect(deviceOf(ANDROID_PHONE)).toBe("Phone");
    expect(deviceOf(ANDROID_TABLET)).toBe("Tablet");
    expect(deviceOf("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)")).toBe("Tablet");
    expect(deviceOf(DESKTOP)).toBe("Desktop");
  });

  it("skips crawlers and empty user agents", () => {
    expect(isBot("")).toBe(true);
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot("Mozilla/5.0 HeadlessChrome/131.0")).toBe(true);
    expect(isBot(DESKTOP)).toBe(false);
  });

  it("names the referring site, and calls this site or no referrer Direct", () => {
    const own = "org-wrapped-latest.onrender.com";
    expect(sourceOf("https://www.google.com/", "", own)).toBe("Google");
    expect(sourceOf("https://google.co.zw/search?q=x", "", own)).toBe("Google");
    expect(sourceOf("https://t.co/abc", "", own)).toBe("X");
    expect(sourceOf("https://github.com/fasoft01/org-wrapped", "", own)).toBe("GitHub");
    expect(sourceOf("https://news.ycombinator.com/item?id=1", "", own)).toBe("Hacker News");
    expect(sourceOf("https://blog.example.dev/post", "", own)).toBe("blog.example.dev");
    expect(sourceOf("", "", own)).toBe("Direct");
    expect(sourceOf("not a url", "", own)).toBe("Direct");
    expect(sourceOf(`https://${own}/me`, "", own)).toBe("Direct");
  });

  it("prefers a ?ref= tag over the referrer", () => {
    expect(sourceOf("https://www.google.com/", "linkedin", "x.dev")).toBe("LinkedIn");
    expect(sourceOf("", "whatsapp", "x.dev")).toBe("WhatsApp");
    expect(sourceOf("", "newsletter", "x.dev")).toBe("Newsletter");
  });
});

describe("kindOfPath", () => {
  it("names the kind of wrap without who it belongs to", () => {
    expect(kindOfPath("/demo")).toBe("demo");
    expect(kindOfPath("/vs/alice/bob")).toBe("versus");
    expect(kindOfPath("/org/acme/projects/api/wrap")).toBe("project");
    expect(kindOfPath("/org/acme/alice")).toBe("member");
    expect(kindOfPath("/me")).toBe("year");
    expect(kindOfPath("/u/alice")).toBe("year");
  });
});

const event = (over: Partial<ActivityEvent>): ActivityEvent => ({
  at: "2026-12-14T10:00:00.000Z",
  visitor: "a",
  kind: "year",
  device: "Desktop",
  source: "Direct",
  city: "Harare",
  country: "ZW",
  countryName: "Zimbabwe",
  lat: -17.83,
  lon: 31.05,
  ...over,
});

describe("summarize", () => {
  const now = new Date("2026-12-14T10:30:00Z");

  it("counts people once however many wraps they open", () => {
    const s = summarize(
      [
        event({ visitor: "a", at: "2026-12-14T10:01:00.000Z" }),
        event({ visitor: "a", at: "2026-12-14T10:02:00.000Z" }),
        event({ visitor: "b", city: "Bulawayo", lat: -20.15, lon: 28.58 }),
        event({ visitor: "c", city: "London", country: "GB", countryName: "United Kingdom", lat: 51.5, lon: -0.13, device: "Phone" }),
      ],
      "live",
      { sample: false, truncated: false, now },
    );
    expect(s.wraps).toBe(4);
    expect(s.people).toBe(3);
    expect(s.countries).toEqual([
      { key: "ZW", label: "Zimbabwe", count: 2 },
      { key: "GB", label: "United Kingdom", count: 1 },
    ]);
    expect(s.devices).toEqual([
      { key: "Desktop", label: "Desktop", count: 2 },
      { key: "Phone", label: "Phone", count: 1 },
    ]);
    const harare = s.places.find((p) => p.city === "Harare")!;
    expect(harare).toMatchObject({ people: 1, wraps: 2, visitors: ["a"], lastAt: "2026-12-14T10:02:00.000Z" });
  });

  it("puts the newest activity first in the feed, with where it happened", () => {
    const s = summarize(
      [event({ visitor: "old", at: "2026-12-14T09:00:00.000Z" }), event({ visitor: "new", at: "2026-12-14T10:20:00.000Z" })],
      "day",
      { sample: false, truncated: false, now },
    );
    expect(s.feed.map((f) => f.visitor)).toEqual(["new", "old"]);
    expect(s.feed[0]).toMatchObject({ city: "Harare", country: "ZW", lat: -17.83, lon: 31.05 });
  });

  it("leaves events without a location off the map but still counts them", () => {
    const s = summarize([event({ lat: null, lon: null, city: null, country: null, countryName: null })], "live", {
      sample: false,
      truncated: false,
      now,
    });
    expect(s.people).toBe(1);
    expect(s.places).toEqual([]);
    expect(s.countries).toEqual([]);
  });
});

describe("sampleEvents", () => {
  it("is stable within a minute and stays inside its range", () => {
    const now = new Date("2026-12-14T10:30:20Z");
    const a = sampleEvents("day", now);
    const b = sampleEvents("day", new Date("2026-12-14T10:30:50Z"));
    expect(a.map((e) => e.visitor)).toEqual(b.map((e) => e.visitor));
    const earliest = now.getTime() - 24 * 60 * 60_000;
    for (const e of a) {
      const t = new Date(e.at).getTime();
      expect(t).toBeGreaterThanOrEqual(earliest);
      expect(t).toBeLessThanOrEqual(now.getTime());
    }
  });
});
