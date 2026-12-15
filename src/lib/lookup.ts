import { isValidName } from "./github/validate";
import type { Provider } from "./provider";

/**
 * The username in what someone typed into the lookup box: "@ada", "ada" or a profile link
 * (github.com/ada, gitlab.com/ada or a self-hosted GitLab's). Null when it isn't a valid username.
 */
export function lookupLogin(typed: string, provider: Provider): string | null {
  const login = typed
    .trim()
    .replace(/^@/, "")
    .replace(provider === "gitlab" ? /^https?:\/\/[^/]+\//i : /^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/[/?#].*$/, "");
  return isValidName(login, provider, "user") ? login : null;
}

/** Where a lookup goes: /u/<login>, plus ?provider=gitlab for GitLab. */
export function lookupPath(login: string, provider: Provider): string {
  return `/u/${encodeURIComponent(login)}${provider === "gitlab" ? "?provider=gitlab" : ""}`;
}
