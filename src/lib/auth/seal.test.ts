import { describe, expect, it } from "vitest";
import { randomState, seal, unseal } from "./seal";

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

  it("makes unguessable OAuth states", () => {
    expect(randomState()).not.toEqual(randomState());
    expect(randomState().length).toBeGreaterThanOrEqual(32);
  });
});
