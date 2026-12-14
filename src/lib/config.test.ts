import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const base = { GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "secret", SESSION_SECRET: "s".repeat(40) };

async function configWith(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries({ ...base, ...env })) vi.stubEnv(k, v);
  const { getConfig } = await import("./config");
  return getConfig;
}

afterEach(() => vi.unstubAllEnvs());

describe("GITHUB_APP_SLUG", () => {
  it("switches sign-in to a GitHub App and knows where organizations install it", async () => {
    const getConfig = await configWith({ GITHUB_APP_SLUG: " Org-Wrapped " });
    expect(getConfig().githubApp).toEqual({ slug: "org-wrapped", installUrl: "https://github.com/apps/org-wrapped/installations/new" });
  });

  it("keeps the OAuth app when unset", async () => {
    const getConfig = await configWith({ GITHUB_APP_SLUG: "" });
    expect(getConfig().githubApp).toBeNull();
  });

  it("refuses something that isn't an app's URL name", async () => {
    const getConfig = await configWith({ GITHUB_APP_SLUG: "https://github.com/apps/x" });
    expect(() => getConfig()).toThrow(/GITHUB_APP_SLUG/);
  });
});
