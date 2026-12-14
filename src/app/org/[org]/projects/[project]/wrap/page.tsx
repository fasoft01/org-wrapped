import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DeniedNotice } from "@/components/notice";
import { WrapSkeleton } from "@/components/wrap-loader";
import { ProjectStory } from "@/components/wrap/project-story";
import { getSession } from "@/lib/auth/session";
import { getProject } from "@/lib/data";
import { isValidLogin, parseYear } from "@/lib/github/validate";
import { guarded } from "@/lib/guard";
import { signInPath } from "@/lib/auth/return-to";
import { projectPath } from "@/lib/wrap/projects";

export async function generateMetadata({ params }: PageProps<"/org/[org]/projects/[project]/wrap">) {
  const { project } = await params;
  return { title: `${decodeURIComponent(project)}, wrapped` };
}

export default function ProjectWrapPage({ params, searchParams }: PageProps<"/org/[org]/projects/[project]/wrap">) {
  return (
    <Suspense fallback={<WrapSkeleton />}>
      {Promise.all([params, searchParams]).then(([{ org, project }, { year, repos }]) => (
        <ProjectWrap
          org={decodeURIComponent(org)}
          slug={decodeURIComponent(project)}
          repos={typeof repos === "string" ? repos : undefined}
          year={parseYear(year)}
        />
      ))}
    </Suspense>
  );
}

async function ProjectWrap({ org, slug, repos, year }: { org: string; slug: string; repos?: string; year: number }) {
  const path = `/org/${encodeURIComponent(org)}/projects/${encodeURIComponent(slug)}/wrap?${new URLSearchParams({ ...(repos ? { repos } : {}), year: String(year) })}`;
  const session = await getSession();
  if (!session) redirect(signInPath(path, "org"));
  if (!isValidLogin(org)) return <DeniedNotice reason="org-not-found" />;
  return guarded(
    async () => {
      const { access, project, stats } = await getProject(session, org, slug, repos, year);
      return (
        <ProjectStory
          org={access.org.login}
          year={year}
          project={project}
          stats={stats}
          backHref={projectPath(access.org.login, project, year)}
        />
      );
    },
    { path, mode: "org" },
  );
}
