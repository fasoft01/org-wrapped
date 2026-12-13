import Link from "next/link";
import type { AccessDenial } from "@/lib/data";
import { GitHubError } from "@/lib/github/client";

const DENIALS: Record<AccessDenial, { title: string; body: string; action?: { href: string; label: string } }> = {
  "needs-org-access": {
    title: "Connect your organization first",
    body: "You signed in for a personal wrap, which can't see organizations or private repos. Sign in again and grant organization access to open team dashboards.",
    action: { href: "/api/auth/login", label: "Grant organization access" },
  },
  "org-not-allowed": {
    title: "This organization isn't enabled here",
    body: "This deployment is limited to specific organizations. Ask whoever runs it to add this one to ALLOWED_ORGS.",
  },
  "org-not-found": {
    title: "We can't see that organization",
    body: "It may not exist, or it restricts third-party apps. An org owner can approve this app under Settings → Third-party access on GitHub.",
  },
  "not-a-member": { title: "You're not a member of this organization", body: "Only members can open its wraps and dashboard." },
  "admins-only": {
    title: "Org owners only",
    body: "Team stats and teammates' wraps are limited to organization owners on this deployment. You can always open your own wrap.",
  },
  "user-not-found": { title: "No such GitHub user", body: "Check the username and try again." },
  "project-not-found": {
    title: "We can't find that project",
    body: "None of its repositories were pushed to in that year, or the link lost its repository list. Pick the repositories again from the dashboard.",
  },
  "not-in-project": {
    title: "Nothing on this project yet",
    body: "There are no commits, merged pull requests or reviews from this person in the project's repositories for that year.",
  },
};

export function Notice({ title, body, action }: { title: string; body: string; action?: { href: string; label: string } }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-24 sm:px-6">
      <div className="h-2 w-16 rounded-full bg-vermilion" />
      <h1 className="display text-[clamp(36px,6vw,52px)]">{title}</h1>
      <p className="text-lg text-[var(--muted)]">{body}</p>
      <Link
        href={action?.href ?? "/"}
        className="mt-2 inline-flex h-12 items-center rounded-full bg-[var(--fg)] px-6 font-semibold text-[var(--bg)]"
      >
        {action?.label ?? "Back home"}
      </Link>
    </div>
  );
}

export function DeniedNotice({ reason }: { reason: AccessDenial }) {
  return <Notice {...DENIALS[reason]} />;
}

export function GitHubErrorNotice({ error }: { error: GitHubError }) {
  switch (error.kind) {
    case "unauthorized":
      return (
        <Notice
          title="Your session expired"
          body="GitHub no longer accepts the saved sign-in. Sign in again to continue."
          action={{ href: "/api/auth/login", label: "Sign in with GitHub" }}
        />
      );
    case "rate-limited":
      return (
        <Notice
          title="GitHub needs a breather"
          body={`The API rate limit was reached${error.resetAt ? `; it resets at ${error.resetAt.toUTCString().slice(17, 22)} UTC` : ""}. Wraps already opened stay cached, so try again shortly.`}
        />
      );
    case "sso":
      return <Notice title="Single sign-on required" body={error.message} />;
    default:
      return <Notice title="GitHub didn't answer as expected" body={error.message} />;
  }
}
