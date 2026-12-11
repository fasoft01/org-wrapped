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
