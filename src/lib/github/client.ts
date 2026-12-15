import "server-only";
import type { Provider } from "../provider";

const ENDPOINT = "https://api.github.com/graphql";

export type GitHubErrorKind = "unauthorized" | "rate-limited" | "sso" | "restricted" | "forbidden" | "not-found" | "unknown";

/**
 * GitHub's wording when an organization hasn't let this app in: an OAuth app it hasn't
 * approved, or a GitHub App it hasn't installed (or not on that repository).
 */
const ORG_RESTRICTED = /OAuth App access restrictions|not accessible by integration/i;

/**
 * A GitHub failure translated into something the UI can explain. GitLab's client raises it too,
 * with `provider` set, so pages handle both alike; "sso" and "restricted" only ever come from GitHub.
 */
export class GitHubError extends Error {
  constructor(
    public readonly kind: GitHubErrorKind,
    message: string,
    public readonly resetAt?: Date,
    public readonly provider: Provider = "github",
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

export interface GraphQLResponse<T> {
  data?: T;
  errors?: { type?: string; message: string; path?: (string | number)[] }[];
}

/**
 * Runs a GraphQL query with the viewer's token. Errors that only affect part
 * of the response (a deleted user, a repo the viewer lost access to) come
 * back as partial data; anything that leaves no data at all throws.
 */
export async function graphql<T>(token: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  return (await graphqlWithErrors<T>(token, query, variables)).data as T;
}

/**
 * Like `graphql`, but also hands back the errors that came with partial data, for callers that
 * must explain a part GitHub left out (an organization field that came back null, say).
 */
export async function graphqlWithErrors<T>(
  token: string,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<GraphQLResponse<T>> {
  const response = await postWithRetry(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "org-wrapped",
    },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });

  if (response.status === 401) throw new GitHubError("unauthorized", "Your GitHub session expired. Sign in again.");
  if (response.status === 403 || response.status === 429) {
    const reset = Number(response.headers.get("x-ratelimit-reset"));
    const sso = response.headers.get("x-github-sso");
    if (sso)
      throw new GitHubError(
        "sso",
        "This organization uses SAML single sign-on. Authorize this app for the organization on GitHub, then try again.",
      );
    if (response.headers.get("x-ratelimit-remaining") === "0" || response.status === 429) {
      throw new GitHubError("rate-limited", "GitHub's API rate limit was reached.", reset ? new Date(reset * 1000) : undefined);
    }
    throw new GitHubError("forbidden", "GitHub refused the request.");
  }
  if (!response.ok) throw new GitHubError("unknown", `GitHub returned ${response.status}.`);

  const body = (await response.json()) as GraphQLResponse<T>;
  if (body.errors?.length && !body.data) {
    const first = body.errors[0];
    if (first.type === "RATE_LIMITED") throw new GitHubError("rate-limited", "GitHub's API rate limit was reached.");
    if (first.type === "NOT_FOUND") throw new GitHubError("not-found", first.message);
    if (ORG_RESTRICTED.test(first.message)) throw new GitHubError("restricted", first.message);
    if (first.type === "FORBIDDEN") throw new GitHubError("forbidden", first.message);
    throw new GitHubError("unknown", first.message);
  }
  return body;
}

/** GitHub's gateway answers that are worth one more try: its GraphQL API times out under load. */
const TRANSIENT = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [400, 1200];

/** fetch, retried after a short pause when GitHub answers 502/503/504. */
async function postWithRetry(url: string, init: RequestInit): Promise<Response> {
  let response = await fetch(url, init);
  for (const delay of RETRY_DELAYS_MS) {
    if (!TRANSIENT.has(response.status)) break;
    await new Promise((resolve) => setTimeout(resolve, delay));
    response = await fetch(url, init);
  }
  return response;
}

/** Whether a failure was GitHub's gateway giving up (a heavy query timing out), not a refusal. */
export function isGatewayFailure(error: unknown): boolean {
  return error instanceof GitHubError && error.kind === "unknown" && /GitHub returned 50[234]\./.test(error.message);
}

/** Whether GitHub's errors say the organization hasn't let this app in (see ORG_RESTRICTED). */
export function isOrgRestriction(errors: GraphQLResponse<unknown>["errors"]): boolean {
  return !!errors?.some((e) => ORG_RESTRICTED.test(e.message));
}

/** Runs async tasks with at most `limit` in flight, keeping GitHub's secondary rate limits happy. */
export async function mapLimit<T, R>(items: T[], limit: number, task: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}
