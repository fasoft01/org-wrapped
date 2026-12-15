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

describe("GitLab settings", () => {
  it("stay off until both halves of the OAuth application are set", async () => {
    expect((await configWith({}))().gitlab).toBeNull();
    const getConfig = await configWith({ GITLAB_CLIENT_ID: "gl", GITLAB_CLIENT_SECRET: "" });
    expect(() => getConfig()).toThrow(/GITLAB_CLIENT_ID and GITLAB_CLIENT_SECRET/);
  });

  it("default to gitlab.com and accept a self-hosted address", async () => {
    const keys = { GITLAB_CLIENT_ID: "gl", GITLAB_CLIENT_SECRET: "secret" };
    expect((await configWith(keys))().gitlab).toEqual({
      clientId: "gl",
      clientSecret: "secret",
      url: "https://gitlab.com",
      publicToken: null,
    });
    expect((await configWith({ ...keys, GITLAB_URL: "https://git.example.com/gitlab/" }))().gitlab?.url).toBe(
      "https://git.example.com/gitlab",
    );
  });

  it("refuse an address that isn't https (except on this machine)", async () => {
    const keys = { GITLAB_CLIENT_ID: "gl", GITLAB_CLIENT_SECRET: "secret" };
    const insecure = await configWith({ ...keys, GITLAB_URL: "http://git.example.com" });
    expect(() => insecure()).toThrow(/https/);
    expect((await configWith({ ...keys, GITLAB_URL: "http://localhost:8929" }))().gitlab?.url).toBe("http://localhost:8929");
  });
});
