import "server-only";
import type { Provider } from "./provider";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DeniedNotice, GitHubErrorNotice } from "@/components/notice";
import { signInPath, type SignInMode } from "./auth/return-to";
import { recentlyReauthed } from "./auth/session";
import { AccessError } from "./data";
import { GitHubError } from "./github/client";

/**
 * Renders `load()`'s result, turning access denials and GitHub failures into
 * friendly screens. Anything else is a real bug and goes to the error boundary.
 *
 * With `here`, a sign-in GitHub no longer accepts is renewed quietly: the person
 * goes through GitHub (which skips the prompt for an app already approved) and
 * lands back on this page. If that was just tried, they get a clear page instead.
 */
export async function guarded(
  load: () => Promise<ReactNode>,
  here?: { path: string; mode: SignInMode },
  /** Whose words a refusal uses, when it isn't the signed-in person's (public lookups). */
  provider?: Provider,
): Promise<ReactNode> {
  let expired = false;
  try {
    return await load();
  } catch (error) {
    if (error instanceof AccessError) return <DeniedNotice reason={error.reason} provider={provider} />;
    if (!(error instanceof GitHubError)) throw error;
    if (error.kind !== "unauthorized" || !here || (await recentlyReauthed())) return <GitHubErrorNotice error={error} />;
    expired = true;
  }
  // Outside the try: redirect() works by throwing, and must not be caught above.
  if (expired && here) redirect(signInPath(here.path, here.mode, true));
  return null;
}
