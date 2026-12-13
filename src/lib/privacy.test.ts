import { describe, expect, it } from "vitest";
import { maskRows } from "./privacy";

const rows = [
  { login: "ada", name: "Ada Lovelace", avatarUrl: "https://a", email: "ada@example.com", commits: 90 },
  { login: "Grace", name: "Grace Hopper", avatarUrl: "https://g", email: null, commits: 120 },
  { login: "linus", name: null, avatarUrl: "https://l", commits: 5 },
];

describe("maskRows", () => {
  it("shows everyone, and marks the viewer, with team access", () => {
    const out = maskRows(rows, "grace", true);
    expect(out.map((r) => r.login)).toEqual(["ada", "Grace", "linus"]);
    expect(out.map((r) => r.isViewer)).toEqual([false, true, false]);
    expect(out.some((r) => r.anonymous)).toBe(false);
  });

  it("without team access keeps the viewer's row and strips everyone else's identity, not their numbers", () => {
    const out = maskRows(rows, "GRACE", false);
    expect(out[1]).toMatchObject({ login: "Grace", name: "Grace Hopper", isViewer: true });
    for (const r of [out[0], out[2]]) {
      expect(r).toMatchObject({ name: null, avatarUrl: "", email: null, anonymous: true, isViewer: false });
      expect(r.login).toMatch(/^teammate-\d+$/);
    }
    expect(out.map((r) => r.commits)).toEqual([90, 120, 5]);
    expect(JSON.stringify(out)).not.toMatch(/ada|Lovelace|linus|example\.com/);
  });

  it("gives anonymous rows distinct keys", () => {
    const logins = maskRows(rows, "nobody", false).map((r) => r.login);
    expect(new Set(logins).size).toBe(rows.length);
  });
});
