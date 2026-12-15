import Link from "next/link";
import { LogoMark } from "./brand";
import type { AccessDenial } from "@/lib/data";
import { getSession } from "@/lib/auth/session";
import { getConfig } from "@/lib/config";
import { GitHubError } from "@/lib/github/client";
import { providerName, type Provider } from "@/lib/provider";

type Denial = { title: string; body: string; action?: { href: string; label: string } };

const DENIALS: Record<AccessDenial, Denial> = {
  "needs-org-access": {
    title: "Connect your organization first",
    body: "You signed in for a personal wrap, which can't see organizations or private repos. Sign in again and grant organization access to open team dashboards.",
    action: { href: "/api/auth/login?provider=github", label: "Grant organization access" },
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
    action: { href: "/api/auth/login?provider=github&mode=personal", label: "Sign in for my wrap" },
  },
  "lookup-busy": {
    title: "Lots of people are unwrapping right now",
    body: "Username lookups share one GitHub allowance, and it needs a few minutes. Sign in instead and your wrap uses your own allowance: it's instant.",
    action: { href: "/api/auth/login?provider=github&mode=personal", label: "Sign in for my wrap" },
  },
  "not-in-project": {
    title: "Nothing on this project yet",
    body: "There are no commits, merged pull requests or reviews from this person in the project's repositories for that year.",
  },
};

/** Where GitLab differs: groups instead of organizations, and nothing to approve. */
const GITLAB_DENIALS: Partial<Record<AccessDenial, Denial>> = {
  "org-not-found": {
    title: "We can't see that group",
    body: "Check the group's path (subgroups too). GitLab only shows the groups you belong to, and public ones.",
  },
  "not-a-member": { title: "You're not a member of this group", body: "Only members can open its wraps and dashboard." },
  "admins-only": {
    title: "Group owners only",
    body: "Teammates' wraps are limited to group owners on this deployment. You can see your own rank on the team dashboard and always open your own wrap; an owner can send you a share link for the rest.",
  },
  "user-not-found": { title: "No such GitLab user", body: "Check the username and try again." },
  "lookup-off": {
    title: "GitLab username lookups are off here",
    body: "This site only makes GitLab wraps for people who sign in. Sign in with GitLab to get yours.",
    action: { href: "/api/auth/login?provider=gitlab", label: "Sign in with GitLab" },
  },
  "lookup-busy": {
    title: "Lots of people are unwrapping right now",
    body: "Username lookups share one GitLab allowance, and it needs a few minutes. Sign in with GitLab instead and your wrap uses your own allowance.",
    action: { href: "/api/auth/login?provider=gitlab", label: "Sign in with GitLab" },
  },
};

/** The signed-in person's provider; GitHub when there's no session (or it can't be read). */
async function currentProvider(): Promise<Provider> {
  return (await getSession().catch(() => null))?.provider ?? "github";
}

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

/** `provider` says whose words to use; without it, the signed-in person's provider. */
export async function DeniedNotice({ reason, provider }: { reason: AccessDenial; provider?: Provider }) {
  const denial = ((provider ?? (await currentProvider())) === "gitlab" && GITLAB_DENIALS[reason]) || DENIALS[reason];
  const action = denial.action?.href === "github-app-access" ? { ...denial.action, href: appAccessUrl() } : denial.action;
  return <Notice {...denial} action={action} />;
}

export function GitHubErrorNotice({ error }: { error: GitHubError }) {
  const name = providerName(error.provider);
  switch (error.kind) {
    case "unauthorized":
      return (
        <Notice
          title="Please sign in again"
          body={`${name} no longer accepts your sign-in for Org Wrapped. That happens when it expires or when the app's access was removed in your ${name} settings. Signing in again fixes it.`}
          action={{ href: `/api/auth/login?provider=${error.provider}`, label: `Sign in with ${name}` }}
        />
      );
    case "rate-limited":
      return (
        <Notice
          title={`${name} needs a breather`}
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
      return <Notice title={`${name} didn't answer as expected`} body={error.message} />;
  }
}
