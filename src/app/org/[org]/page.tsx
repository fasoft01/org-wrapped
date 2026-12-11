import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Leaderboard } from "@/components/dashboard/leaderboard";
import { OpenWrapForm } from "@/components/open-wrap-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Avatar, recentYears, YearSwitcher } from "@/components/ui";
import { getSession, type Session } from "@/lib/auth/session";
import { getTeam } from "@/lib/data";
import type { TeamMemberStats } from "@/lib/github/fetchers";
import { isValidLogin, parseYear } from "@/lib/github/validate";
import { guarded } from "@/lib/guard";
import { DeniedNotice } from "@/components/notice";

export async function generateMetadata({ params }: PageProps<"/org/[org]">) {
  const { org } = await params;
  return { title: `${decodeURIComponent(org)} dashboard` };
}

export default function OrgPage({ params, searchParams }: PageProps<"/org/[org]">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      {Promise.all([params, searchParams]).then(([{ org }, { year }]) => (
        <Dashboard org={decodeURIComponent(org)} year={parseYear(year)} />
      ))}
    </Suspense>
  );
}

async function Dashboard({ org, year }: { org: string; year: number }) {
  const session = await getSession();
  if (!session) redirect("/api/auth/login");
  if (!isValidLogin(org)) return <DeniedNotice reason="org-not-found" />;
  return guarded(() => DashboardBody({ session, org, year }));
}

async function DashboardBody({ session, org, year }: { session: Session; org: string; year: number }) {
  const { access, members } = await getTeam(session, org, year);
  const o = access.org;
  const sum = (key: keyof TeamMemberStats) => members.reduce((s, m) => s + (m[key] as number), 0);
  const teamMonths = Array.from({ length: 12 }, (_, i) => members.reduce((s, m) => s + m.months[i], 0));
  const active = members.filter((m) => m.commits + m.pullRequests + m.reviews > 0);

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

        <section aria-label="Team totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi value={sum("commits")} label="commits" className="bg-vermilion text-white" />
          <Kpi value={sum("mergedPullRequests")} label="pull requests merged" className="bg-sun text-ink" />
          <Kpi value={sum("reviewedForOthers")} label="pull requests reviewed" className="bg-cobalt text-white" />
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
                Pull requests that haven&apos;t merged yet. Unmerged work is invisible work: help it over the line.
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

        <section className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
            <h2 className="display text-3xl">The team&apos;s year</h2>
            <p className="text-sm text-[var(--muted)]">Contributions per month, everyone together</p>
            <TeamMonths months={teamMonths} />
          </div>
          <Awards members={members} />
        </section>

        <section className="mt-4">
          <Leaderboard rows={members} org={o.login} year={year} canOpen={access.canSeeTeam} />
        </section>

        <section className="mt-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <h2 className="display text-3xl">Unwrap anyone</h2>
          <p className="mt-1 mb-5 text-[var(--muted)]">Outside collaborators too, as long as they worked in {o.login}.</p>
          <OpenWrapForm orgs={[o.login]} />
        </section>

        <p className="mt-6 text-sm text-[var(--muted)]">
          Counts come from GitHub&apos;s contribution data for {o.login} in {year}. Contributions to repos you can&apos;t see are left out.
          Refreshed every 15 minutes.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}

function Kpi({ value, label, className }: { value: number; label: string; className: string }) {
  return (
    <div className={`rounded-3xl p-6 ${className}`}>
      <div className="display tabular text-[clamp(48px,5vw,68px)]">{value.toLocaleString("en")}</div>
      <div className="font-semibold opacity-85">{label}</div>
    </div>
  );
}

function TeamMonths({ months }: { months: number[] }) {
  const max = Math.max(1, ...months);
  const peak = months.indexOf(Math.max(...months));
  const labels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return (
    <div className="mt-6 grid h-52 grid-cols-12 items-end gap-2">
      {months.map((v, i) => (
        <div key={i} className="group flex h-full flex-col items-center justify-end gap-2">
          <span className="tabular text-xs text-[var(--muted)] opacity-0 transition group-hover:opacity-100">{v.toLocaleString("en")}</span>
          <div
            className={`w-full rounded-t-lg ${i === peak ? "bg-vermilion" : "bg-[var(--fg)] opacity-80"}`}
            style={{ height: `${Math.max(2, (v / max) * 100)}%` }}
            title={`${labels[i]}: ${v.toLocaleString("en")}`}
          />
          <span className="text-xs font-semibold text-[var(--muted)]">{labels[i][0]}</span>
        </div>
      ))}
    </div>
  );
}

function Awards({ members }: { members: TeamMemberStats[] }) {
  const top = (key: keyof TeamMemberStats) => {
    const best = members.reduce<TeamMemberStats | null>((b, m) => ((m[key] as number) > ((b?.[key] as number) ?? 0) ? m : b), null);
    return best ? { member: best, value: best[key] as number } : null;
  };
  const awards = [
    { title: "Commit Champion", award: top("commits"), unit: "commits" },
    { title: "Merge Master", award: top("mergedPullRequests"), unit: "PRs merged" },
    { title: "Review Hero", award: top("reviewedForOthers"), unit: "reviews" },
    { title: "Iron Streak", award: top("longestStreak"), unit: "days in a row" },
    { title: "Always There", award: top("activeDays"), unit: "active days" },
  ].filter((a) => a.award);

  return (
    <div className="rounded-3xl bg-ink p-6 text-paper">
      <h2 className="display text-3xl">Team awards</h2>
      <ul className="mt-4 flex flex-col divide-y divide-white/10">
        {awards.map(({ title, award, unit }) => (
          <li key={title} className="flex items-center gap-3 py-3">
            <Avatar src={award!.member.avatarUrl} alt="" size={40} />
            <div className="flex-1">
              <div className="text-xs font-bold tracking-wider text-sun uppercase">{title}</div>
              <div className="font-semibold">{award!.member.name ?? award!.member.login}</div>
            </div>
            <div className="text-right">
              <div className="display tabular text-2xl">{award!.value.toLocaleString("en")}</div>
              <div className="text-xs text-paper/60">{unit}</div>
            </div>
          </li>
        ))}
        {awards.length === 0 && <li className="py-3 text-paper/70">No activity yet this year.</li>}
      </ul>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-24 sm:px-6" aria-busy="true">
      <div className="h-16 w-72 animate-pulse rounded-2xl bg-[var(--line)]" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-36 animate-pulse rounded-3xl bg-[var(--line)]" />
        ))}
      </div>
      <p className="mt-8 text-[var(--muted)]" role="status">
        Counting everyone&apos;s commits, pull requests and reviews…
      </p>
    </main>
  );
}
