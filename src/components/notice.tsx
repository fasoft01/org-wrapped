import Link from "next/link";
import { LogoMark } from "./brand";
import type { AccessDenial } from "@/lib/data";
import { getConfig } from "@/lib/config";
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
    body: "Check the name. If it's right, the organization probably hasn't approved Org Wrapped yet: open the app's access page on GitHub and click Grant (owners) or Request (members) next to it.",
    action: { href: "github-app-access", label: "Approve on GitHub" },
  },
  "not-a-member": { title: "You're not a member of this organization", body: "Only members can open its wraps and dashboard." },
  "admins-only": {
    title: "Org owners only",
    body: "Teammates' wraps are limited to organization owners on this deployment. You can see your own rank on the team dashboard and always open your own wrap; an owner can send you a share link for the rest.",
  },
  "user-not-found": { title: "No such GitHub user", body: "Check the username and try again." },
  "project-not-found": {
    title: "We can't find that project",
    body: "None of its repositories were pushed to in that year, or the link lost its repository list. Pick the repositories again from the dashboard.",
  },
  "lookup-off": {
    title: "Username lookups are off here",
    body: "This site only makes wraps for people who sign in. Sign in with GitHub to get yours.",
    action: { href: "/api/auth/login?mode=personal", label: "Sign in for my wrap" },
  },
  "lookup-busy": {
    title: "Lots of people are unwrapping right now",
    body: "Username lookups share one GitHub allowance, and it needs a few minutes. Sign in instead and your wrap uses your own allowance: it's instant.",
    action: { href: "/api/auth/login?mode=personal", label: "Sign in for my wrap" },
  },
  "not-in-project": {
    title: "Nothing on this project yet",
    body: "There are no commits, merged pull requests or reviews from this person in the project's repositories for that year.",
  },
};

export function Notice({ title, body, action }: { title: string; body: string; action?: { href: string; label: string } }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-16 sm:px-6 sm:py-24">
      <Link href="/" className="mb-6 flex items-center gap-2.5" aria-label="Org Wrapped home">
        <LogoMark />
        <span className="display text-2xl">Org Wrapped</span>
      </Link>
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

/**
 * Where an organization lets the app in: a GitHub App's install page, or an OAuth app's
 * access page in the person's GitHub settings (Grant / Request per organization).
 */
function appAccessUrl(): string {
  const { githubApp, githubClientId } = getConfig();
  return githubApp?.installUrl ?? `https://github.com/settings/connections/applications/${encodeURIComponent(githubClientId)}`;
}

export function DeniedNotice({ reason }: { reason: AccessDenial }) {
  const denial = DENIALS[reason];
  const action = denial.action?.href === "github-app-access" ? { ...denial.action, href: appAccessUrl() } : denial.action;
  return <Notice {...denial} action={action} />;
}

export function GitHubErrorNotice({ error }: { error: GitHubError }) {
  switch (error.kind) {
    case "unauthorized":
      return (
        <Notice
          title="Please sign in again"
          body="GitHub no longer accepts your sign-in for Org Wrapped. That happens when it expires or when the app's access was removed in your GitHub settings. Signing in again fixes it."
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
    case "restricted":
      return getConfig().githubApp ? (
        <Notice
          title="Org Wrapped isn't added to this organization yet"
          body="Organizations choose which repositories Org Wrapped may read, read-only. An owner adds it in a minute from GitHub; members can ask an owner to. Once it's added, come back and it opens."
          action={{ href: appAccessUrl(), label: "Add Org Wrapped on GitHub" }}
        />
      ) : (
        <Notice
          title="Your organization hasn't approved Org Wrapped yet"
          body="Organizations on GitHub decide which apps may read their data. Open Org Wrapped's access page on GitHub and, next to your organization, click Grant if you're an owner or Request if you're not (an owner then gets an email). Come back once it's approved."
          action={{ href: appAccessUrl(), label: "Approve on GitHub" }}
        />
      );
    case "sso":
      return <Notice title="Single sign-on required" body={error.message} />;
    default:
      return <Notice title="GitHub didn't answer as expected" body={error.message} />;
  }
}
