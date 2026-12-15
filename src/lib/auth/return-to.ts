/**
 * Where to send someone after signing in. Only paths on this site are accepted:
 * anything that could leave it ("//evil.com", "/\\evil.com", "https://…") is dropped,
 * so a crafted sign-in link can't bounce people to another site.
 */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || value.length > 500) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  if (/[\u0000-\u001f]/.test(value)) return null;
  return value;
}

export type SignInMode = "personal" | "org";

type SignInProvider = "github" | "gitlab";

/**
 * The sign-in link that brings someone back to `next`. `reauth` marks a quiet
 * re-sign-in after GitHub stopped accepting the saved one. Without `provider`, sign-in goes back to
 * whichever provider this browser last used.
 */
export function signInPath(next: string, mode: SignInMode, reauth = false, provider?: SignInProvider): string {
  const params = new URLSearchParams();
  if (provider) params.set("provider", provider);
  if (mode === "personal") params.set("mode", "personal");
  const safe = safeNext(next);
  if (safe) params.set("next", safe);
  if (reauth) params.set("reauth", "1");
  const query = params.toString();
  return `/api/auth/login${query ? `?${query}` : ""}`;
}
