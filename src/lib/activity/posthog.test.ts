import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { capture, posthogConfig, queryEvents, queryTotals } = await import("./posthog");

const ENV = { POSTHOG_KEY: "phc_test", POSTHOG_API_KEY: "phx_test", POSTHOG_PROJECT_ID: "12345" };

describe("posthogConfig", () => {
  it("needs all three keys, and a numeric project id", () => {
    expect(posthogConfig({})).toBeNull();
    expect(posthogConfig({ ...ENV, POSTHOG_API_KEY: "" })).toBeNull();
    expect(posthogConfig({ ...ENV, POSTHOG_PROJECT_ID: "my-project" })).toBeNull();
  });

  it("derives the query host from the ingestion host", () => {
    expect(posthogConfig(ENV)).toMatchObject({ ingestHost: "https://us.i.posthog.com", apiHost: "https://us.posthog.com" });
    expect(posthogConfig({ ...ENV, POSTHOG_HOST: "https://eu.i.posthog.com/" })).toMatchObject({
      ingestHost: "https://eu.i.posthog.com",
      apiHost: "https://eu.posthog.com",
    });
    // Self-hosted PostHog serves both from one address.
    expect(posthogConfig({ ...ENV, POSTHOG_HOST: "https://ph.example.com" })).toMatchObject({ apiHost: "https://ph.example.com" });
  });
});

describe("queryEvents", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads HogQL rows into events, dropping ones it can't use", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        results: [
          ["2026-12-14T10:00:00Z", "v_0123456789abcdef01234567", "year", "Phone", "GitHub", "Harare", "zw", "Zimbabwe", -17.83, "31.05"],
          ["2026-12-14T09:00:00Z", "v_x", "something-else", "Phone", "GitHub", null, null, null, null, null],
          ["2026-12-14T08:00:00Z", "v_y", "demo", "Fridge", null, null, null, null, null, null],
          ["2026-12-14T07:00:00Z", "v_z", "demo", "Phone", null, "Johannesburg", "ZA", "South Africa", -26.2, 28.04, "Africa/Harare"],
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { events, truncated } = await queryEvents(posthogConfig(ENV)!, "live");

    expect(truncated).toBe(false);
    expect(events).toEqual([
      {
        at: "2026-12-14T10:00:00.000Z",
        visitor: "abcdef01234567".slice(-12),
        kind: "year",
        device: "Phone",
        source: "GitHub",
        city: "Harare",
        country: "ZW",
        countryName: "Zimbabwe",
        lat: -17.83,
        lon: 31.05,
      },
      {
        at: "2026-12-14T08:00:00.000Z",
        visitor: "v_y",
        kind: "demo",
        device: "Desktop",
        source: "Direct",
        city: null,
        country: null,
        countryName: null,
        lat: null,
        lon: null,
      },
      // GeoIP said Johannesburg; the phone's time zone says Zimbabwe, and wins.
      {
        at: "2026-12-14T07:00:00.000Z",
        visitor: "v_z",
        kind: "demo",
        device: "Phone",
        source: "Direct",
        city: null,
        country: "ZW",
        countryName: "Zimbabwe",
        lat: -17.83,
        lon: 31.05,
      },
    ]);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://us.posthog.com/api/projects/12345/query/");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer phx_test");
    expect(JSON.parse(init.body as string).query.query).toContain("toIntervalMinute(30)");
  });

  it("fails loudly when PostHog refuses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 403 })),
    );
    await expect(queryEvents(posthogConfig(ENV)!, "day")).rejects.toThrow("403");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ code: "permission_denied", detail: "You don't have access to the project." }, { status: 403 })),
    );
    await expect(queryEvents(posthogConfig(ENV)!, "day")).rejects.toThrow(
      "PostHog query answered 403: permission_denied - You don't have access to the project.",
    );
  });
});

describe("capture", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the kind, device, source and IP for GeoIP, and nothing that names anyone", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await capture(posthogConfig(ENV)!, "v_abc", {
      kind: "year",
      device: "Phone",
      source: "GitHub",
      ip: "203.0.113.7",
      timeZone: "Africa/Harare",
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://us.i.posthog.com/i/v0/e/");
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ api_key: "phc_test", event: "wrap_started", distinct_id: "v_abc" });
    expect(body.properties).toEqual({
      kind: "year",
      device: "Phone",
      source: "GitHub",
      time_zone: "Africa/Harare",
      $ip: "203.0.113.7",
      $process_person_profile: false,
      $lib: "org-wrapped-server",
    });
  });
});

describe("queryTotals", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("counts every wrap ever, with no time window", async () => {
    const fetchMock = vi.fn(async () => Response.json({ results: [[1234, "567", 21]] }));
    vi.stubGlobal("fetch", fetchMock);
    const totals = await queryTotals(posthogConfig(ENV)!);
    expect(totals).toEqual({ wraps: 1234, people: 567, countries: 21 });
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as { query: { query: string } };
    expect(sent.query.query).toContain("wrap_started");
    expect(sent.query.query).not.toContain("toIntervalMinute");
  });

  it("reads an empty answer as zero, and a refusal as an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ results: [] })),
    );
    expect(await queryTotals(posthogConfig(ENV)!)).toEqual({ wraps: 0, people: 0, countries: 0 });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ detail: "nope" }, { status: 403 })),
    );
    await expect(queryTotals(posthogConfig(ENV)!)).rejects.toThrow("403");
  });
});
