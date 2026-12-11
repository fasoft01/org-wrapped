import type { RawActivity, RawCommit } from "./types";

/** Builds a commit at a given local time, with a +02:00 offset unless one is passed. */
export function commitAt(localDateTime: string, message = "chore: work", offset = "+02:00"): RawCommit {
  return {
    oid: Math.random().toString(16).slice(2),
    authoredDate: `${localDateTime}:00${offset}`,
    message,
    additions: 10,
    deletions: 2,
    repository: "acme/api",
    url: "https://github.com/acme/api/commit/abc",
  };
}

export function activity(overrides: Partial<RawActivity> = {}): RawActivity {
  return {
    user: { login: "ada", name: "Ada Lovelace", avatarUrl: "https://avatars.githubusercontent.com/u/1" },
    year: 2026,
    organization: "acme",
    totals: { commits: 0, pullRequests: 0, reviews: 0, issues: 0, restricted: 0 },
    calendar: [],
    repositories: [],
    commits: [],
    pullRequests: [],
    reviews: [],
    truncated: false,
    ...overrides,
  };
}
