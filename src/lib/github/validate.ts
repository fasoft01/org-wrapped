/** GitHub logins and org names: alphanumerics and single hyphens, at most 39 characters. */
const LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export function isValidLogin(value: string): boolean {
  return LOGIN.test(value);
}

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
