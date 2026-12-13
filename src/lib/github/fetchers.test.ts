import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { fetchViewer } = await import("./fetchers");
const { GitHubError } = await import("./client");

const profile = { login: "ada", name: "Ada Lovelace", avatarUrl: "https://avatars.githubusercontent.com/u/1" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Answers the profile query and the organizations query separately, like GitHub does. */
function github(orgs: () => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) =>
      String(init.body).includes("ViewerOrganizations") ? orgs() : json({ data: { viewer: profile } }),
    ),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("fetchViewer", () => {
  it("signs in a personal (read:user) token even though GitHub refuses its organizations", async () => {
    github(() =>
      json({
        data: null,
        errors: [{ type: "INSUFFICIENT_SCOPES", message: "Your token has not been granted the required scopes: read:org" }],
      }),
    );
    await expect(fetchViewer("token")).resolves.toEqual({ ...profile, organizations: [] });
  });

  it("lists organizations when the token may see them", async () => {
    const acme = { login: "acme", name: "Acme", avatarUrl: "https://avatars.githubusercontent.com/u/2", viewerCanAdminister: true };
    github(() => json({ data: { viewer: { organizations: { nodes: [acme, null] } } } }));
    await expect(fetchViewer("token")).resolves.toEqual({ ...profile, organizations: [acme] });
  });

  it("still fails when the sign-in itself is no longer valid", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ message: "Bad credentials" }, 401)),
    );
    await expect(fetchViewer("token")).rejects.toBeInstanceOf(GitHubError);
  });
});
