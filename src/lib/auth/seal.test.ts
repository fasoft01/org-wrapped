import { describe, expect, it } from "vitest";
import { issuedByCurrentClient, randomState, seal, sessionEnded, unseal } from "./seal";

const SECRET = "a-very-long-test-secret-of-at-least-32-chars";
const data = {
  token: "gho_test",
  login: "ada",
  name: "Ada",
  avatarUrl: "https://avatars.githubusercontent.com/u/1",
  access: "personal" as const,
};

describe("session sealing", () => {
  it("round-trips the session", async () => {
    const sealed = await seal(data, SECRET, 60);
    expect(sealed).not.toContain("gho_test");
    expect(await unseal(sealed, SECRET)).toEqual(data);
  });

  it("rejects a cookie sealed with another secret", async () => {
    const sealed = await seal(data, SECRET, 60);
    expect(await unseal(sealed, `${SECRET}-rotated`)).toBeNull();
  });

  it("rejects tampered and expired cookies", async () => {
    const sealed = await seal(data, SECRET, 60);
    expect(await unseal(`${sealed.slice(0, -4)}AAAA`, SECRET)).toBeNull();
    const expired = await seal(data, SECRET, -10);
    expect(await unseal(expired, SECRET)).toBeNull();
  });

  it("keeps the client that issued the token", async () => {
    const withClient = { ...data, clientId: "Iv23liApp" };
    expect(await unseal(await seal(withClient, SECRET, 60), SECRET)).toEqual(withClient);
  });

  it("makes unguessable OAuth states", () => {
    expect(randomState()).not.toEqual(randomState());
    expect(randomState().length).toBeGreaterThanOrEqual(32);
  });
});

describe("issuedByCurrentClient", () => {
  it("accepts tokens from the client signing people in now, and no other", () => {
    expect(issuedByCurrentClient({ ...data, clientId: "Iv23liApp" }, "Iv23liApp", true)).toBe(true);
    expect(issuedByCurrentClient({ ...data, clientId: "Ov23liOld" }, "Iv23liApp", true)).toBe(false);
    expect(issuedByCurrentClient({ ...data, clientId: "Ov23liOld" }, "Ov23liNew", false)).toBe(false);
  });

  it("signs out cookies that predate the client field once a GitHub App is in use", () => {
    expect(issuedByCurrentClient(data, "Iv23liApp", true)).toBe(false);
    expect(issuedByCurrentClient(data, "Ov23liOld", false)).toBe(true);
  });
});

describe("sessionEnded", () => {
  it("ends a session at its end time, and treats cookies without one as ended", () => {
    expect(sessionEnded({ ...data, endsAt: 1000 }, 999)).toBe(false);
    expect(sessionEnded({ ...data, endsAt: 1000 }, 1000)).toBe(true);
    expect(sessionEnded(data, 0)).toBe(true);
  });

  it("survives sealing", async () => {
    const withEnd = { ...data, endsAt: 1_900_000_000 };
    expect(await unseal(await seal(withEnd, SECRET, 60), SECRET)).toEqual(withEnd);
  });
});

describe("GitLab sessions", () => {
  it("keep their provider through sealing", async () => {
    const gitlab = { ...data, access: "org" as const, provider: "gitlab" as const };
    expect(await unseal(await seal(gitlab, SECRET, 60), SECRET)).toEqual(gitlab);
  });

  it("read cookies from before GitLab sign-in as GitHub's", async () => {
    const { providerOf } = await import("./seal");
    const unsealed = await unseal(await seal(data, SECRET, 60), SECRET);
    expect(unsealed).not.toHaveProperty("provider");
    expect(providerOf(unsealed!)).toBe("github");
  });
});
