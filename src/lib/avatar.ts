/**
 * GitLab avatars are served through /api/avatar so the Content-Security-Policy can stay "images
 * from this site and GitHub only". These helpers are pure: safe anywhere, and tested.
 */
const GRAVATAR = ["https://secure.gravatar.com", "https://www.gravatar.com"];
const PROXY = "/api/avatar?src=";

/** Whether /api/avatar may fetch `src`: Gravatar avatars, or anything on the configured GitLab. */
export function avatarSourceAllowed(src: string, gitlabUrl: string | null): boolean {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (GRAVATAR.includes(url.origin)) return url.pathname.startsWith("/avatar/");
  if (!gitlabUrl) return false;
  const base = new URL(gitlabUrl);
  return url.origin === base.origin && `${url.pathname}/`.startsWith(`${base.pathname.replace(/\/$/, "")}/`);
}

/** The proxied address for a GitLab avatar (already absolute). */
export function proxiedAvatar(absoluteUrl: string): string {
  return `${PROXY}${encodeURIComponent(absoluteUrl)}`;
}

/**
 * The original address behind a proxied avatar, for server-side rendering (the share card fetches
 * images itself, with no CSP in the way). Anything else comes back unchanged.
 */
export function upstreamAvatar(url: string): string {
  if (!url.startsWith(PROXY)) return url;
  const src = new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("src");
  return src ?? url;
}
