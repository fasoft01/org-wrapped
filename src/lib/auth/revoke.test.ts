import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const APP = { clientId: "Ov23liTest", clientSecret: "shh" };

async function load() {
  vi.resetModules();
  return import("./revoke");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("revokeToken", () => {
  it("asks GitHub to revoke the token with the app's own credentials", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const { revokeToken } = await load();
    await revokeToken("gho_abc", APP);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.github.com/applications/Ov23liTest/token");
    expect(init.method).toBe("DELETE");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("Ov23liTest:shh").toString("base64")}`);
    expect(JSON.parse(String(init.body))).toEqual({ access_token: "gho_abc" });
  });

  it("revokes a token once, however often its cookie comes back", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const { revokeToken } = await load();
    await revokeToken("gho_abc", APP);
    await revokeToken("gho_abc", APP);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("tries again later when GitHub couldn't revoke it", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { revokeToken } = await load();
    await revokeToken("gho_abc", APP);
    await revokeToken("gho_abc", APP);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("scheduleRevoke", () => {
  it("revokes the token when the session ends, and only arms one timer per token", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const { scheduleRevoke } = await load();
    const endsAt = Date.parse("2026-12-15T12:00:00Z") / 1000;
    scheduleRevoke("gho_abc", endsAt, APP);
    scheduleRevoke("gho_abc", endsAt, APP);

    await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000 - 1000);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
