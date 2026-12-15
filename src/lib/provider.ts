/**
 * Where a sign-in comes from. GitHub is the original and the default: sessions and passes made
 * before GitLab existed carry no provider and mean GitHub. Safe to import from client components.
 */
export type Provider = "github" | "gitlab";

export const PROVIDERS: readonly Provider[] = ["github", "gitlab"];

export function parseProvider(value: unknown): Provider | null {
  return value === "github" || value === "gitlab" ? value : null;
}

/** "GitHub" or "GitLab", for sentences. */
export function providerName(provider: Provider | undefined): string {
  return provider === "gitlab" ? "GitLab" : "GitHub";
}

/** What the provider calls a change waiting to merge. */
export function changeName(provider: Provider | undefined, plural = false): string {
  if (provider === "gitlab") return plural ? "merge requests" : "merge request";
  return plural ? "pull requests" : "pull request";
}

/** How someone with a share link signs in to open it. */
export function signInHint(provider: Provider | undefined, login?: string): string {
  const as = login ? ` as @${login}` : "";
  return provider === "gitlab" ? `sign in with GitLab${as}` : `sign in with GitHub${as}, choosing organization access`;
}

/**
 * The provider's words in a sentence written GitHub's way: on GitLab, "pull request" becomes
 * "merge request", "PR" becomes "MR", "private repos" becomes "private projects" and "GitHub"
 * becomes "GitLab". GitHub text comes back as it is.
 */
export function providerWords(text: string, provider: Provider | undefined): string {
  if (provider !== "gitlab") return text;
  return text
    .replace(/\b([Pp])ull request/g, (_, p: string) => (p === "P" ? "Merge request" : "merge request"))
    .replace(/\bPR(s?)\b/g, "MR$1")
    .replace(/\bprivate repo(s?)\b/g, "private project$1")
    .replace(/\bGitHub\b/g, "GitLab");
}

/** What the provider calls an organization. */
export function orgName(provider: Provider | undefined): string {
  return provider === "gitlab" ? "group" : "organization";
}
