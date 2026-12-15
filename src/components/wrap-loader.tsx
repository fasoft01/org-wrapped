import { redirect } from "next/navigation";
import { getSession, type Session } from "@/lib/auth/session";
import { getConfig } from "@/lib/config";
import { getProjectWrap, getTeamInvite, getViewer, getViewerOrgs, getWrap } from "@/lib/data";
import { isValidName, parseYear } from "@/lib/github/validate";
import { guarded } from "@/lib/guard";
import { signInPath } from "@/lib/auth/return-to";
import { projectPath } from "@/lib/wrap/projects";
import { Loader, WRAP_STEPS } from "./loader";
import { DeniedNotice } from "./notice";
import { WrapStory, type TeamInvite } from "./wrap/story";

/** Shared by /me and /org/[org]/[login]: resolves who and which year, then plays the story. */
export async function WrapLoader({
  org,
  login,
  yearParam,
  project,
  repos,
}: {
  org: string | null;
  login: string | null;
  yearParam: string | string[] | undefined;
  /** A project slug (with `repos` for a hand-picked set): the wrap covers that project only. */
  project?: string;
  repos?: string;
}) {
  // This page, so signing in (or a quiet re-sign-in) brings the person back to it.
  const query = new URLSearchParams();
  if (typeof yearParam === "string") query.set("year", yearParam);
  if (project) query.set("project", project);
  if (repos) query.set("repos", repos);
  const path = `${org && login ? `/org/${encodeURIComponent(org)}/${encodeURIComponent(login)}` : "/me"}${query.size ? `?${query}` : ""}`;
  const mode = org ? "org" : "personal";

  const session = await getSession();
  if (!session) redirect(signInPath(path, mode));

  return guarded(
    async () => {
      const who = login ?? (await getViewer(session)).login;
      if (!isValidName(who, session.provider, "user")) return <DeniedNotice reason="user-not-found" />;
      if (org && !isValidName(org, session.provider, "org")) return <DeniedNotice reason="org-not-found" />;
      const year = parseYear(typeof yearParam === "string" ? yearParam : undefined);

      if (org && project) {
        // A project wrap has no share image of its own yet: the summary offers text.
        const scoped = await getProjectWrap(session, org, who, project, repos, year);
        return <WrapStory wrap={scoped.wrap} backHref={projectPath(org, scoped.project, year)} />;
      }

      const { wrap } = await getWrap(session, org, who, year);
      // Their own year, outside any organization: point them at their team view.
      const teamInvite = !org && !session.isDevToken && who === (await getViewer(session)).login ? await inviteFor(session) : undefined;

      const base = org ? `/api/card/${encodeURIComponent(org)}/${encodeURIComponent(who)}` : "/api/card/me";
      return <WrapStory wrap={wrap} backHref={org ? `/org/${org}` : "/"} imageHref={`${base}?year=${year}`} teamInvite={teamInvite} />;
    },
    { path, mode },
  );
}

/**
 * The cover's team invite. OAuth app: a personal sign-in is offered organization access.
 * GitHub App: organizations that added it open directly; otherwise, the person's public
 * organizations are invited to add it.
 */
async function inviteFor(session: Session): Promise<TeamInvite | undefined> {
  if (session.provider === "gitlab") {
    // GitLab sign-ins always see their groups: point straight at them.
    const groups = await getViewerOrgs(session).catch(() => []);
    if (!groups.length) return undefined;
    return { orgs: groups, href: groups.length === 1 ? `/org/${groups[0].login}` : "/", kind: "open" };
  }
  const { githubApp } = getConfig();
  if (!githubApp) {
    return session.access === "personal" ? { orgs: await getTeamInvite(session), href: signInPath("/", "org"), kind: "unlock" } : undefined;
  }
  const installed = await getViewerOrgs(session).catch(() => []);
  if (installed.length > 0) return { orgs: installed, href: installed.length === 1 ? `/org/${installed[0].login}` : "/", kind: "open" };
  return { orgs: await getTeamInvite(session), href: githubApp.installUrl, kind: "add" };
}

export function WrapSkeleton() {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink px-6 text-paper">
      <Loader title="Wrapping your year…" steps={WRAP_STEPS} tone="dark" />
    </div>
  );
}
