import { describe, expect, it } from "vitest";
import { safeNext, signInPath } from "./return-to";

describe("safeNext", () => {
  it("keeps paths on this site", () => {
    expect(safeNext("/org/acme/ada?year=2026&project=custom&repos=a,b")).toBe("/org/acme/ada?year=2026&project=custom&repos=a,b");
    expect(safeNext("/me")).toBe("/me");
  });

  it("drops anything that could leave the site", () => {
    for (const bad of [
      "//evil.com",
      "/\\evil.com",
      "https://evil.com",
      "evil.com/x",
      "javascript:alert(1)",
      "/a\nb",
      "",
      null,
      undefined,
      `/${"x".repeat(600)}`,
    ]) {
      expect(safeNext(bad)).toBeNull();
    }
  });
});

describe("signInPath", () => {
  it("carries the mode, the way back and the re-sign-in marker", () => {
    expect(signInPath("/me", "personal")).toBe("/api/auth/login?mode=personal&next=%2Fme");
    expect(signInPath("/org/acme?year=2026", "org", true)).toBe("/api/auth/login?next=%2Forg%2Facme%3Fyear%3D2026&reauth=1");
    expect(signInPath("//evil.com", "org")).toBe("/api/auth/login");
  });
});
