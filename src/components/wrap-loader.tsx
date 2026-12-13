import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getProjectWrap, getViewer, getWrap } from "@/lib/data";
import { isValidLogin, parseYear } from "@/lib/github/validate";
import { guarded } from "@/lib/guard";
import { projectPath } from "@/lib/wrap/projects";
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
  const session = await getSession();
  if (!session) redirect("/api/auth/login");

  return guarded(async () => {
    const who = login ?? (await getViewer(session)).login;
    if (!isValidLogin(who)) return <DeniedNotice reason="user-not-found" />;
    const year = parseYear(typeof yearParam === "string" ? yearParam : undefined);

    if (org && project) {
      // A project wrap has no share image of its own yet: the summary offers text.
      const scoped = await getProjectWrap(session, org, who, project, repos, year);
      return <WrapStory wrap={scoped.wrap} backHref={projectPath(org, scoped.project, year)} />;
    }

    const { wrap } = await getWrap(session, org, who, year);

    const base = org ? `/api/card/${encodeURIComponent(org)}/${encodeURIComponent(who)}` : "/api/card/me";
    return <WrapStory wrap={wrap} backHref={org ? `/org/${org}` : "/"} imageHref={`${base}?year=${year}`} />;
  });
}

export function WrapSkeleton() {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink text-paper">
      <div className="flex flex-col items-center gap-6">
        <div className="flex gap-2" aria-hidden="true">
          {["bg-vermilion", "bg-sun", "bg-cobalt", "bg-pink"].map((c, i) => (
            <span key={c} className={`size-4 animate-bounce rounded-full ${c}`} style={{ animationDelay: `${i * 0.12}s` }} />
          ))}
        </div>
        <p className="display text-3xl" role="status">
          Wrapping your year…
        </p>
        <p className="max-w-xs text-center text-sm text-paper/60">
          Reading commits, pull requests and reviews from GitHub. Busy years take a few seconds.
        </p>
      </div>
    </div>
  );
}
