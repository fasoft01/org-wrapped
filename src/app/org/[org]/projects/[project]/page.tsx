import Link from "next/link";
import { Loader, PROJECT_STEPS } from "@/components/loader";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Leaderboard } from "@/components/dashboard/leaderboard";
import { Awards, Kpi, TeamMonths } from "@/components/dashboard/widgets";
import { DeniedNotice } from "@/components/notice";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { recentYears, YearSwitcher } from "@/components/ui";
import { getSession, type Session } from "@/lib/auth/session";
import { getProject } from "@/lib/data";
import { isValidName, parseYear } from "@/lib/github/validate";
import { guarded } from "@/lib/guard";
import { signInPath } from "@/lib/auth/return-to";
import { projectPath, projectQuery } from "@/lib/wrap/projects";

export async function generateMetadata({ params }: PageProps<"/org/[org]/projects/[project]">) {
  const { org, project } = await params;
  return { title: `${decodeURIComponent(project)} · ${decodeURIComponent(org)}` };
}

export default function ProjectPage({ params, searchParams }: PageProps<"/org/[org]/projects/[project]">) {
  return (
    <Suspense fallback={<ProjectSkeleton />}>
      {Promise.all([params, searchParams]).then(([{ org, project }, { year, repos }]) => (
        <ProjectDashboard
          org={decodeURIComponent(org)}
          slug={decodeURIComponent(project)}
          repos={typeof repos === "string" ? repos : undefined}
          yearParam={year}
        />
      ))}
    </Suspense>
  );
}

async function ProjectDashboard({
  org,
  slug,
  repos,
  yearParam,
}: {
  org: string;
  slug: string;
  repos?: string;
  yearParam: string | string[] | undefined;
}) {
  // The default year depends on today's date: read it only once this is a live request.
  await connection();
  const year = parseYear(yearParam);
  const path = `/org/${encodeURIComponent(org)}/projects/${encodeURIComponent(slug)}?${new URLSearchParams({ ...(repos ? { repos } : {}), year: String(year) })}`;
  const session = await getSession();
  if (!session) redirect(signInPath(path, "org"));
  if (!isValidName(org, session.provider, "org")) return <DeniedNotice reason="org-not-found" />;
  return guarded(() => ProjectBody({ session, org, slug, repos, year }), { path, mode: "org" });
}

async function ProjectBody({
  session,
  org,
  slug,
  repos,
  year,
}: {
  session: Session;
  org: string;
  slug: string;
  repos?: string;
  year: number;
}) {
  const { access, project, activity, stats } = await getProject(session, org, slug, repos, year);
  const o = access.org;
  const query = projectQuery(project);
  const withYear = (y: number) => projectPath(o.login, project, y);
  const t = stats.totals;
  // Commit authors carry no email; the organization's member list has public ones.
  const emails = new Map(o.members.map((m) => [m.login.toLowerCase(), m.email]));
  const withEmails = stats.members.map((m) => ({ ...m, email: emails.get(m.login.toLowerCase()) ?? null }));
  const maxRepo = Math.max(1, ...stats.repos.map((r) => r.commits));
  const viewerInProject = stats.members.some((m) => m.login.toLowerCase() === access.viewer.login.toLowerCase());

  return (
    <>
      <SiteHeader session={session} viewer={access.viewer} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-[var(--muted)]">
          <Link href="/" className="hover:text-[var(--fg)]">
            Home
          </Link>{" "}
          /{" "}
          <Link href={`/org/${o.login}?year=${year}`} className="hover:text-[var(--fg)]">
            {o.login}
          </Link>{" "}
          / {project.name}
        </nav>

        <section className="flex flex-col gap-6 pb-6 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="font-semibold text-vermilion">Project</p>
            <h1 className="display text-[clamp(44px,7vw,80px)] [text-wrap:balance]">{project.name}</h1>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Repositories in this project">
              {activity.repos.map((r) => (
                <li key={r.name}>
                  <a
                    href={r.url}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] px-3 py-1 text-sm font-semibold hover:border-[var(--fg)]"
                  >
                    {r.language && <span className="size-2.5 rounded-full" style={{ background: r.language.color ?? "currentColor" }} />}
                    {r.name}
                    {r.branch && <span className="font-normal text-[var(--muted)]">{r.branch}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <YearSwitcher year={year} years={recentYears()} hrefFor={withYear} />
        </section>

        <section aria-label="Play the wraps" className="mb-4 flex flex-col gap-3 sm:flex-row">
          <Link
            href={projectPath(o.login, project, year, "/wrap")}
            className="inline-flex h-14 items-center justify-center gap-3 rounded-full bg-vermilion px-7 text-lg font-semibold text-white shadow-[0_10px_30px_-10px_var(--color-vermilion)] transition hover:-translate-y-0.5"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
            Play the project&apos;s wrap
          </Link>
          {viewerInProject && (
            <Link
              href={`/org/${o.login}/${access.viewer.login}?year=${year}&${query}`}
              className="inline-flex h-14 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] px-7 text-lg font-semibold transition hover:border-[var(--fg)]"
            >
              My wrap on {project.name}
            </Link>
          )}
        </section>

        <section aria-label="Project totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi value={t.commits} label="commits" className="bg-vermilion text-white" />
          <Kpi value={t.mergedPullRequests} label="pull requests merged" className="bg-sun text-ink" />
          <Kpi value={t.contributors} label="contributors" className="bg-cobalt text-white" />
          <Kpi value={t.additions + t.deletions} label="lines changed" className="bg-ink text-paper dark:bg-paper dark:text-ink" />
        </section>

        {t.openPullRequests > 0 && (
          <section
            aria-label="Unmerged work"
            className="mt-4 flex flex-col gap-2 rounded-3xl border-2 border-dashed border-sun p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <h2 className="display text-2xl">Work waiting to land</h2>
              <p className="text-sm text-[var(--muted)]">Open pull requests in this project&apos;s repositories.</p>
            </div>
            <div>
              <div className="display tabular text-4xl">{t.openPullRequests.toLocaleString("en")}</div>
              <div className="text-sm text-[var(--muted)]">open now</div>
            </div>
          </section>
        )}

        <section className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
            <h2 className="display text-3xl">The project&apos;s year</h2>
            <p className="text-sm text-[var(--muted)]">Commits per month, all repositories together</p>
            <TeamMonths months={stats.months} />
          </div>
          <Awards members={stats.members} />
        </section>

        <section className="mt-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <h2 className="display text-3xl">Where the work went</h2>
          <p className="text-sm text-[var(--muted)]">Commits per repository on its working branch</p>
          <ul className="mt-5 flex flex-col gap-4">
            {stats.repos.map((r) => (
              <li key={r.name} className="grid gap-1.5 sm:grid-cols-[minmax(0,14rem)_1fr_auto] sm:items-center sm:gap-4">
                <span className="truncate font-semibold">{r.name}</span>
                <div className="h-3 overflow-hidden rounded-full bg-[var(--line)]">
                  <div className="h-full rounded-full bg-vermilion" style={{ width: `${Math.max(1, (r.commits / maxRepo) * 100)}%` }} />
                </div>
                <span className="tabular text-sm text-[var(--muted)]">
                  {r.commits.toLocaleString("en")} commits · {r.contributors} {r.contributors === 1 ? "person" : "people"}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-4">
          <Leaderboard
            rows={withEmails}
            org={o.login}
            year={year}
            canOpen={access.canSeeTeam}
            linkQuery={query}
            title={`${project.name} leaderboard`}
            shareScope={`${project.name} at ${o.name ?? o.login}`}
          />
        </section>

        <p className="mt-6 text-sm text-[var(--muted)]">
          Commits are read from each repository&apos;s working branch (development when it has one, else production) for {year}; pull
          requests merged in {year}.
          {stats.unlinkedCommits > 0 &&
            ` ${stats.unlinkedCommits.toLocaleString("en")} commits came from email addresses not linked to a GitHub account: counted in the totals, not ranked.`}
          {activity.truncated && " Very busy repositories are sampled."}
          {activity.missing?.length
            ? ` GitHub didn't return the ${activity.missing.join(" or ")} this time, so they're left out.`
            : ""}{" "}
          Refreshed every 15 minutes.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}

function ProjectSkeleton() {
  return (
    <main className="mx-auto grid min-h-[70vh] w-full max-w-6xl place-items-center px-4 py-16 sm:px-6" aria-busy="true">
      <Loader title="Wrapping the project…" steps={PROJECT_STEPS} />
    </main>
  );
}
