import "server-only";
import { rest } from "./client";

/** The scopes a lookup token may carry: read-only, and nothing that reaches repositories' files. */
const ALLOWED_SCOPES = new Set(["read_api", "read_user"]);

/**
 * Why a GitLab lookup token isn't safe to use for anonymous visitors, or null when it is.
 *
 * GitLab has no "public data only" token, so the token must belong to an account that can't see
 * anything private: read-only scopes (read_api is needed for merge requests), not an administrator,
 * and a member of no group and no project. Anything a lookup returns is then public already.
 */
export async function publicTokenProblem(token: string): Promise<string | null> {
  const [self, me, groups, projects] = await Promise.all([
    rest<{ scopes?: string[]; active?: boolean; revoked?: boolean }>(token, "/personal_access_tokens/self"),
    rest<{ is_admin?: boolean; bot?: boolean }>(token, "/user"),
    rest<unknown[]>(token, "/groups", { min_access_level: 10, per_page: 1, all_available: false }),
    rest<unknown[]>(token, "/projects", { membership: true, per_page: 1, simple: true }),
  ]);
  if (!self || !self.scopes) return "it must be a personal access token";
  if (self.revoked || self.active === false) return "it has been revoked or has expired";
  const extra = self.scopes.filter((s) => !ALLOWED_SCOPES.has(s));
  if (extra.length) return `it may only have the read_api scope (it also has ${extra.join(", ")})`;
  if (!self.scopes.includes("read_api")) return "it needs the read_api scope";
  if (!me) return "GitLab didn't return its account";
  if (me.is_admin) return "it belongs to an administrator, who can see private data";
  if (me.bot) return "it belongs to a group or project bot, which can see that group's or project's private data";
  if (groups === null || groups.length) return "its account is a member of a group, whose private data it could see";
  if (projects === null || projects.length) return "its account is a member of a project, whose private data it could see";
  return null;
}
