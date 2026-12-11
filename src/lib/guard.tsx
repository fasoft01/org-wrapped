import "server-only";
import type { ReactNode } from "react";
import { DeniedNotice, GitHubErrorNotice } from "@/components/notice";
import { AccessError } from "./data";
import { GitHubError } from "./github/client";

/**
 * Renders `load()`'s result, turning access denials and GitHub failures into
 * friendly screens. Anything else is a real bug and goes to the error boundary.
 */
export async function guarded(load: () => Promise<ReactNode>): Promise<ReactNode> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof AccessError) return <DeniedNotice reason={error.reason} />;
    if (error instanceof GitHubError) return <GitHubErrorNotice error={error} />;
    throw error;
  }
}
