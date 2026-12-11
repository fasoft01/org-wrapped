import { describe, expect, it } from "vitest";
import { isProductionBranch, resolveBranches } from "./branches";

describe("resolveBranches", () => {
  it("finds main and dev in a git-flow repo whose default is dev", () => {
    expect(resolveBranches(["dev", "main", "feat/x"], "dev")).toEqual({ production: "main", development: "dev" });
  });

  it("prefers a dedicated production branch over main", () => {
    expect(resolveBranches(["main", "production"], "main")).toEqual({ production: "production", development: "main" });
  });

  it("treats a single-branch repo as everything-is-production", () => {
    expect(resolveBranches(["main", "fix/typo"], "main")).toEqual({ production: "main", development: null });
  });

  it("falls back to the default branch when no name matches", () => {
    expect(resolveBranches(["trunk"], "trunk")).toEqual({ production: "trunk", development: null });
  });

  it("matches names case-insensitively but returns the real name", () => {
    expect(resolveBranches(["Main", "Develop"], "Develop")).toEqual({ production: "Main", development: "Develop" });
  });

  it("honours custom lists", () => {
    expect(resolveBranches(["live", "next"], "next", { production: ["live"], development: ["next"] })).toEqual({
      production: "live",
      development: "next",
    });
  });
});

describe("isProductionBranch", () => {
  it("uses the resolved branch when known", () => {
    expect(isProductionBranch("main", "main")).toBe(true);
    expect(isProductionBranch("dev", "main")).toBe(false);
  });

  it("falls back to the name list for repos without branch data", () => {
    expect(isProductionBranch("master", null)).toBe(true);
    expect(isProductionBranch("dev", null)).toBe(false);
    expect(isProductionBranch(undefined, null)).toBe(false);
  });
});
