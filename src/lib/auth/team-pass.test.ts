import { describe, expect, it } from "vitest";
import { seal, unseal } from "./seal";
import { passCookieName, passGrants, sealPass, unsealPass } from "./team-pass";

const SECRET = "a-very-long-test-secret-of-at-least-32-chars";
const pass = { org: "Acme", to: "Ada", by: "Grace" };

describe("team passes", () => {
  it("round-trips, lowercasing the org and recipient", async () => {
    const sealed = await sealPass(pass, SECRET, 60);
    const out = await unsealPass(sealed, SECRET);
    expect(out).toMatchObject({ org: "acme", to: "ada", by: "Grace" });
    expect(out!.expiresAt).toBeGreaterThan(Date.now() / 1000);
    expect(sealed).not.toContain("ada");
  });

  it("rejects tampered, expired and re-keyed passes", async () => {
    const sealed = await sealPass(pass, SECRET, 60);
    expect(await unsealPass(`${sealed.slice(0, -4)}AAAA`, SECRET)).toBeNull();
    expect(await unsealPass(sealed, `${SECRET}-rotated`)).toBeNull();
    expect(await unsealPass(await sealPass(pass, SECRET, -10), SECRET)).toBeNull();
    expect(await unsealPass("not-a-pass", SECRET)).toBeNull();
  });

  it("can't be swapped with a session cookie either way", async () => {
    const session = await seal({ token: "gho_x", login: "ada", name: null, avatarUrl: "https://a", access: "org" }, SECRET, 60);
    expect(await unsealPass(session, SECRET)).toBeNull();
    expect(await unseal(await sealPass(pass, SECRET, 60), SECRET)).toBeNull();
  });

  it("only grants the named person in the named organization", async () => {
    const out = await unsealPass(await sealPass(pass, SECRET, 60), SECRET);
    expect(passGrants(out, "ACME", "ADA")).toBe(true);
    expect(passGrants(out, "acme", "linus")).toBe(false);
    expect(passGrants(out, "other", "ada")).toBe(false);
    expect(passGrants(null, "acme", "ada")).toBe(false);
  });

  it("names one cookie per organization", () => {
    expect(passCookieName("Acme-Labs")).toBe("ow_pass_acme-labs");
  });
});
