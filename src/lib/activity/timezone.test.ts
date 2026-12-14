import { describe, expect, it } from "vitest";
import { isKnownTimeZone, locate, type Located } from "./timezone";

const johannesburg: Located = { city: "Johannesburg", country: "ZA", countryName: "South Africa", lat: -26.2, lon: 28.04 };
const nowhere: Located = { city: null, country: null, countryName: null, lat: null, lon: null };

describe("locate", () => {
  it("trusts the device's time zone when GeoIP puts the network in another country", () => {
    expect(locate(johannesburg, "Africa/Harare")).toEqual({ city: null, country: "ZW", countryName: "Zimbabwe", lat: -17.83, lon: 31.05 });
  });

  it("keeps GeoIP's city when both agree on the country", () => {
    expect(locate(johannesburg, "Africa/Johannesburg")).toBe(johannesburg);
  });

  it("places an event GeoIP couldn't, and understands old zone names", () => {
    expect(locate(nowhere, "Asia/Calcutta")).toMatchObject({ country: "IN", countryName: "India" });
  });

  it("falls back to GeoIP for a missing, unknown or country-less zone", () => {
    for (const zone of [null, undefined, "", "UTC", "Etc/GMT+2", "Mars/Olympus", "__proto__"]) {
      expect(locate(johannesburg, zone)).toBe(johannesburg);
    }
  });
});

describe("isKnownTimeZone", () => {
  it("accepts only tzdata zones", () => {
    expect(isKnownTimeZone("Africa/Harare")).toBe(true);
    expect(isKnownTimeZone("constructor")).toBe(false);
    expect(isKnownTimeZone(42)).toBe(false);
  });
});
