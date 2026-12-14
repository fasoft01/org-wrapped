import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getProjectWrap, getTeamInvite, getViewer, getWrap } from "@/lib/data";
import { isValidLogin, parseYear } from "@/lib/github/validate";
import { guarded } from "@/lib/guard";
import { signInPath } from "@/lib/auth/return-to";
import { projectPath } from "@/lib/wrap/projects";
import { Loader, WRAP_STEPS } from "./loader";
import { DeniedNotice } from "./notice";
import { WrapStory } from "./wrap/story";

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
      if (!isValidLogin(who)) return <DeniedNotice reason="user-not-found" />;
      const year = parseYear(typeof yearParam === "string" ? yearParam : undefined);

      if (org && project) {
        // A project wrap has no share image of its own yet: the summary offers text.
        const scoped = await getProjectWrap(session, org, who, project, repos, year);
        return <WrapStory wrap={scoped.wrap} backHref={projectPath(org, scoped.project, year)} />;
      }

      const { wrap } = await getWrap(session, org, who, year);
      // Signed in personally, looking at their own year: invite them to see their team rank too.
      const teamInvite =
        !org && session.access === "personal" && !session.isDevToken
          ? { orgs: await getTeamInvite(session), href: signInPath("/", "org") }
          : undefined;

      const base = org ? `/api/card/${encodeURIComponent(org)}/${encodeURIComponent(who)}` : "/api/card/me";
      return <WrapStory wrap={wrap} backHref={org ? `/org/${org}` : "/"} imageHref={`${base}?year=${year}`} teamInvite={teamInvite} />;
    },
    { path, mode },
  );
}

export function WrapSkeleton() {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink px-6 text-paper">
      <Loader title="Wrapping your year…" steps={WRAP_STEPS} tone="dark" />
    </div>
  );
}
