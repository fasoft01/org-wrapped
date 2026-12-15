import { describe, expect, it } from "vitest";
import { isValidLogin, parseYear, yearRange } from "./validate";

describe("isValidLogin", () => {
  it("accepts real logins", () => {
    for (const login of ["fasoft01", "dean-daryl", "a", "65laura", "A".repeat(39)]) expect(isValidLogin(login)).toBe(true);
  });
  it("rejects anything that could change a search query", () => {
    for (const login of ["", "-ada", "ada-", "a--b", "ada org:other", "ada\nx", "A".repeat(40), "ada/../x"]) {
      expect(isValidLogin(login)).toBe(false);
    }
  });
});

describe("parseYear and yearRange", () => {
  const now = new Date("2026-12-11T10:00:00Z");
  it("defaults to the current year and rejects the future", () => {
    expect(parseYear(undefined, now)).toBe(2026);
    expect(parseYear("2027", now)).toBe(2026);
    expect(parseYear("2025", now)).toBe(2025);
    expect(parseYear("1999", now)).toBe(2026);
  });
  it("stops the current year at now", () => {
    expect(yearRange(2026, now)).toEqual({
      from: "2026-01-01T00:00:00Z",
      to: "2026-12-11T10:00:00Z",
      fromDate: "2026-01-01",
      toDate: "2026-12-11",
    });
    expect(yearRange(2025, now).toDate).toBe("2025-12-31");
  });
});

describe("GitLab names", async () => {
  const { addressToGroup, groupToAddress, isValidName } = await import("./validate");

  it("accept GitLab usernames GitHub would refuse", () => {
    for (const name of ["ada.lovelace", "ada_l", "_ada", "a.b-c_d"]) expect(isValidName(name, "gitlab", "user")).toBe(true);
    for (const name of ["ada.lovelace", "ada_l"]) expect(isValidName(name, "github", "user")).toBe(false);
  });

  it("refuse what GitLab does, and anything that could change an address", () => {
    for (const name of ["", ".ada", "-ada", "ada.", "repo.git", "x.atom", "ada/x", "a b", "ada?x", "ada~x"]) {
      expect(isValidName(name, "gitlab", "user")).toBe(false);
    }
  });

  it("take subgroups as one address segment and turn them back into GitLab paths", () => {
    expect(isValidName("acme~platform~api", "gitlab", "org")).toBe(true);
    expect(isValidName("acme~~x", "gitlab", "org")).toBe(false);
    expect(isValidName("acme/platform", "gitlab", "org")).toBe(false);
    expect(groupToAddress("acme/platform")).toBe("acme~platform");
    expect(addressToGroup("acme~platform")).toBe("acme/platform");
  });
});
