import { beforeEach, describe, expect, it } from "vitest";
import { allow, resetRateLimits } from "./rate-limit";

describe("allow", () => {
  beforeEach(resetRateLimits);

  it("lets `limit` requests through per window, then refuses", () => {
    expect([1, 2, 3].map(() => allow("ip", 2, 1000, 0))).toEqual([true, true, false]);
  });

  it("frees a slot once the oldest request leaves the window", () => {
    allow("ip", 1, 1000, 0);
    expect(allow("ip", 1, 1000, 500)).toBe(false);
    expect(allow("ip", 1, 1000, 1001)).toBe(true);
  });

  it("counts each key separately", () => {
    allow("a", 1, 1000, 0);
    expect(allow("b", 1, 1000, 0)).toBe(true);
  });
});
