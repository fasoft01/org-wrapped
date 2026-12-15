import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

type Account = {
  scopes?: string[];
  revoked?: boolean;
  is_admin?: boolean;
  bot?: boolean;
  groups?: unknown[];
  projects?: unknown[];
  noSelf?: boolean;
};

async function check(account: Account) {
  vi.resetModules();
  vi.stubEnv("GITHUB_CLIENT_ID", "id");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "secret");
  vi.stubEnv("SESSION_SECRET", "s".repeat(40));
  vi.stubEnv("GITLAB_CLIENT_ID", "gl-id");
  vi.stubEnv("GITLAB_CLIENT_SECRET", "gl-secret");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const path = new URL(input).pathname.replace("/api/v4", "");
      if (path === "/personal_access_tokens/self")
        return account.noSelf
          ? json({ message: "404 Not Found" }, 404)
          : json({ scopes: account.scopes ?? ["read_api"], active: true, revoked: !!account.revoked });
      if (path === "/user") return json({ id: 1, username: "lookups", is_admin: account.is_admin, bot: account.bot ?? false });
      if (path === "/groups") return json(account.groups ?? []);
      if (path === "/projects") return json(account.projects ?? []);
      throw new Error(`Unexpected ${path}`);
    }),
  );
  const { publicTokenProblem } = await import("./public-token");
  return publicTokenProblem("token");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("publicTokenProblem", () => {
  it("accepts a read-only token from an account that belongs to nothing", async () => {
    await expect(check({})).resolves.toBeNull();
    await expect(check({ scopes: ["read_api", "read_user"] })).resolves.toBeNull();
  });

  it("refuses anything that could read private data", async () => {
    await expect(check({ scopes: ["api"] })).resolves.toMatch(/only have the read_api scope.*api/);
    await expect(check({ scopes: ["read_api", "read_repository"] })).resolves.toMatch(/read_repository/);
    await expect(check({ scopes: ["read_user"] })).resolves.toMatch(/needs the read_api scope/);
    await expect(check({ is_admin: true })).resolves.toMatch(/administrator/);
    await expect(check({ bot: true })).resolves.toMatch(/bot/);
    await expect(check({ groups: [{ id: 1 }] })).resolves.toMatch(/member of a group/);
    await expect(check({ projects: [{ id: 1 }] })).resolves.toMatch(/member of a project/);
    await expect(check({ revoked: true })).resolves.toMatch(/revoked/);
    await expect(check({ noSelf: true })).resolves.toMatch(/personal access token/);
  });
});
