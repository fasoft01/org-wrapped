import Link from "next/link";
import { Loader, TEAM_STEPS } from "@/components/loader";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Leaderboard } from "@/components/dashboard/leaderboard";
import { Awards, Kpi, TeamMonths } from "@/components/dashboard/widgets";
import { OpenWrapForm } from "@/components/open-wrap-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Avatar, recentYears, YearSwitcher } from "@/components/ui";
import { getSession, type Session } from "@/lib/auth/session";
import { getProjects, getTeam, type OrgAccess } from "@/lib/data";
import { projectPath } from "@/lib/wrap/projects";
import { ProjectsPanel } from "@/components/dashboard/projects-panel";
import { ShareDashboard } from "@/components/dashboard/share-dashboard";
import type { TeamMemberStats } from "@/lib/github/fetchers";
import { isValidName, parseYear } from "@/lib/github/validate";
import { changeName } from "@/lib/provider";
import { guarded } from "@/lib/guard";
import { signInPath } from "@/lib/auth/return-to";
import { DeniedNotice } from "@/components/notice";

export async function generateMetadata({ params }: PageProps<"/org/[org]">) {
  const { org } = await params;
  return { title: `${decodeURIComponent(org)} dashboard` };
}

export default function OrgPage({ params, searchParams }: PageProps<"/org/[org]">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      {Promise.all([params, searchParams]).then(([{ org }, { year }]) => (
        <Dashboard org={decodeURIComponent(org)} yearParam={year} />
      ))}
    </Suspense>
  );
}

async function Dashboard({ org, yearParam }: { org: string; yearParam: string | string[] | undefined }) {
  // The default year depends on today's date: read it only once this is a live request.
  await connection();
  const year = parseYear(yearParam);
  const path = `/org/${encodeURIComponent(org)}?year=${year}`;
  const session = await getSession();
  if (!session) redirect(signInPath(path, "org"));
  if (!isValidName(org, session.provider, "org")) return <DeniedNotice reason="org-not-found" />;
  return guarded(() => DashboardBody({ session, org, year }), { path, mode: "org" });
}

async function DashboardBody({ session, org, year }: { session: Session; org: string; year: number }) {
  const { access, members } = await getTeam(session, org, year);
  const o = access.org;
  const sum = (key: keyof TeamMemberStats) => members.reduce((s, m) => s + (m[key] as number), 0);
  const teamMonths = Array.from({ length: 12 }, (_, i) => members.reduce((s, m) => s + m.months[i], 0));
  const active = members.filter((m) => m.commits + m.pullRequests + m.reviews > 0);
  const changes = changeName(session.provider, true);
  const gitlab = session.provider === "gitlab";

  return (
    <>
      <SiteHeader session={session} viewer={access.viewer} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-[var(--muted)]">
          <Link href="/" className="hover:text-[var(--fg)]">
            Home
          </Link>{" "}
          / {o.login}
        </nav>
        <section className="flex flex-col gap-6 pb-8 md:flex-row md:items-end md:justify-between">
          <div className="flex items-center gap-5">
            <Avatar src={o.avatarUrl} alt="" size={72} className="rounded-2xl" />
            <div>
              <h1 className="display text-[clamp(44px,6vw,72px)]">{o.name ?? o.login}</h1>
              <p className="text-[var(--muted)]">
                {members.length} members · {active.length} active in {year}
              </p>
            </div>
          </div>
          <YearSwitcher year={year} years={recentYears()} hrefFor={(y) => `/org/${o.login}?year=${y}`} />
        </section>

        {access.pass && <PassBanner pass={access.pass} />}

        <section aria-label="Team totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi value={sum("commits")} label="commits" className="bg-vermilion text-white" />
          <Kpi value={sum("mergedPullRequests")} label={`${changes} merged`} className="bg-sun text-ink" />
          <Kpi value={sum("reviewedForOthers")} label={`${changes} reviewed`} className="bg-cobalt text-white" />
          <Kpi value={sum("activeDays")} label="person-days of work" className="bg-ink text-paper dark:bg-paper dark:text-ink" />
        </section>

        {sum("openPullRequests") + sum("abandonedPullRequests") > 0 && (
          <section
            aria-label="Unmerged work"
            className="mt-4 flex flex-col gap-2 rounded-3xl border-2 border-dashed border-sun p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <h2 className="display text-2xl">Work waiting to land</h2>
              <p className="text-sm text-[var(--muted)]">
                {gitlab ? "Merge requests" : "Pull requests"} that haven&apos;t merged yet. Unmerged work is invisible work: help it over
                the line.
              </p>
            </div>
            <div className="flex gap-6">
              <div>
                <div className="display tabular text-4xl">{sum("openPullRequests").toLocaleString("en")}</div>
                <div className="text-sm text-[var(--muted)]">open now</div>
              </div>
              <div>
                <div className="display tabular text-4xl">{sum("abandonedPullRequests").toLocaleString("en")}</div>
                <div className="text-sm text-[var(--muted)]">closed, unmerged</div>
              </div>
            </div>
          </section>
        )}

        {/* Projects are read from GitHub repositories; GitLab groups don't have that view yet. */}
        {!gitlab && (
          <Suspense fallback={<ProjectsSkeleton />}>
            <Projects session={session} org={o.login} year={year} />
          </Suspense>
        )}

        <section className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
            <h2 className="display text-3xl">The team&apos;s year</h2>
            <p className="text-sm text-[var(--muted)]">Contributions per month, everyone together</p>
            <TeamMonths months={teamMonths} />
          </div>
          <Awards members={members} />
        </section>

        <section className="mt-4">
          <Leaderboard
            rows={members}
            org={o.login}
            year={year}
            canOpen={access.canSeeTeam}
            shareScope={o.name ?? o.login}
            provider={session.provider}
          />
        </section>

        {access.canSeeTeam && (
          <section className="mt-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
            <h2 className="display text-3xl">Unwrap anyone</h2>
            <p className="mt-1 mb-5 text-[var(--muted)]">Outside collaborators too, as long as they worked in {o.login}.</p>
            <OpenWrapForm orgs={[o.login]} provider={session.provider} />
          </section>
        )}

        {access.canShare && (
          <section className="mt-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
            <h2 className="display text-3xl">Share the team view</h2>
            <p className="mt-1 mb-5 text-[var(--muted)]">
              Members normally see only their own name here. Make a link that shows one member everyone&apos;s stats: it works only for
              them, after they sign in, until it runs out.
            </p>
            <ShareDashboard
              org={o.login}
              provider={session.provider}
              members={o.members
                .filter((m) => m.login.toLowerCase() !== access.viewer.login.toLowerCase())
                .map((m) => ({ login: m.login, name: m.name }))}
            />
          </section>
        )}

        <p className="mt-6 text-sm text-[var(--muted)]">
          {gitlab
            ? `Counts come from GitLab activity in ${o.name ?? o.login} and its subgroups in ${year}. Projects you can't see are left out.`
            : `Counts come from GitHub's contribution data for ${o.login} in ${year}. Contributions to repos you can't see are left out.`}{" "}
          Refreshed every 15 minutes.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}

/** Projects found in repository names, and a picker for any other combination. */
async function Projects({ session, org, year }: { session: Session; org: string; year: number }) {
  const { repos, projects } = await getProjects(session, org, year);
  if (repos.length === 0) return null;
  return (
    <section aria-labelledby="projects" className="mt-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
      <h2 id="projects" className="display text-3xl">
        Projects
      </h2>
      <p className="mt-1 text-[var(--muted)]">
        A product is often several repositories. See each project&apos;s year, its leaderboard and its own wrap.
      </p>
      <ProjectsPanel
        org={org}
        year={year}
        projects={projects.map((p) => ({ ...p, href: projectPath(org, p, year) }))}
        repos={repos.filter((r) => !r.isArchived).map((r) => ({ name: r.name, description: r.description, language: r.language }))}
      />
    </section>
  );
}

/** Tells a member why they see names (a share link), or why a share link didn't work for them. */
function PassBanner({ pass }: { pass: NonNullable<OrgAccess["pass"]> }) {
  const until = new Date(pass.expiresAt * 1000).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
  return pass.forViewer ? (
    <p className="mb-4 rounded-2xl border border-cobalt px-4 py-3 text-sm">
      <strong>@{pass.by}</strong> shared the full team view with you, until {until}.
    </p>
  ) : (
    <p className="mb-4 rounded-2xl border-2 border-dashed border-sun px-4 py-3 text-sm">
      The share link you opened is for <strong>@{pass.to}</strong>, so names stay hidden. If that&apos;s you, sign out and sign in as @
      {pass.to}; otherwise ask @{pass.by} for a link of your own.
    </p>
  );
}

function ProjectsSkeleton() {
  return <div className="mt-4 h-40 animate-pulse rounded-3xl bg-[var(--line)]" aria-label="Loading projects" />;
}

function DashboardSkeleton() {
  return (
    <main className="mx-auto grid min-h-[70vh] w-full max-w-6xl place-items-center px-4 py-16 sm:px-6" aria-busy="true">
      <Loader title="Building the team's year…" steps={TEAM_STEPS} />
    </main>
  );
}
