import type { Provider } from "../provider";

/** GitHub logins and org names: alphanumerics and single hyphens, at most 39 characters. */
const LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export function isValidLogin(value: string): boolean {
  return LOGIN.test(value);
}

/**
 * One GitLab path segment (a username, or one level of a group path): letters, digits, "_", "-"
 * and "."; starts with a letter, digit or "_"; not ending in ".", ".git" or ".atom".
 */
const GITLAB_SEGMENT = /^[a-z\d_][a-z\d_.-]{0,254}$/i;

function isValidGitLabSegment(value: string): boolean {
  return GITLAB_SEGMENT.test(value) && !/(\.|\.git|\.atom)$/i.test(value);
}

/**
 * Subgroups are joined with "~" in this site's addresses ("acme~platform" for acme/platform), so
 * a group stays one path segment: "/" would read as the next part of the address.
 */
export const GITLAB_SUBGROUP_SEPARATOR = "~";

/** A GitLab group path in its address form ("acme~platform"), at most 20 levels deep. */
export function isValidGitLabGroup(value: string): boolean {
  const parts = value.split(GITLAB_SUBGROUP_SEPARATOR);
  return parts.length <= 20 && parts.every(isValidGitLabSegment);
}

/** A username, or an organization's address name, valid for the signed-in person's provider. */
export function isValidName(value: string, provider: Provider, kind: "user" | "org"): boolean {
  if (provider === "github") return isValidLogin(value);
  return kind === "org" ? isValidGitLabGroup(value) : isValidGitLabSegment(value);
}

/** A GitLab group's full path ("acme/platform") in its address form ("acme~platform"), and back. */
export const groupToAddress = (fullPath: string) => fullPath.split("/").join(GITLAB_SUBGROUP_SEPARATOR);
export const addressToGroup = (address: string) => address.split(GITLAB_SUBGROUP_SEPARATOR).join("/");

/** The earliest year GitHub has contribution data for. */
const FIRST_YEAR = 2008;

/** A year from the URL, clamped to what GitHub can answer; the current year when absent or bad. */
export function parseYear(value: string | string[] | undefined, now = new Date()): number {
  const current = now.getUTCFullYear();
  const year = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(year) && year >= FIRST_YEAR && year <= current ? year : current;
}

/** The span GitHub's contributionsCollection accepts: the year so far, at most up to now. */
export function yearRange(year: number, now = new Date()): { from: string; to: string; fromDate: string; toDate: string } {
  const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59));
  const to = end < now ? end : now;
  return {
    from: `${year}-01-01T00:00:00Z`,
    to: to.toISOString().replace(/\.\d{3}Z$/, "Z"),
    fromDate: `${year}-01-01`,
    toDate: to.toISOString().slice(0, 10),
  };
}
