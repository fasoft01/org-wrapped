import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand";
import { OpenWrapForm } from "@/components/open-wrap-form";
import { Landing } from "@/components/landing/landing";
import { MakerCoffee } from "@/components/maker-coffee";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Avatar, Panel } from "@/components/ui";
import { getSession, type Session } from "@/lib/auth/session";
import { ConfigError, getConfig } from "@/lib/config";
import { getFeatured, getViewer, getViewerOrgs, gitlabLookupsOn } from "@/lib/data";
import { guarded } from "@/lib/guard";

export default function HomePage(props: PageProps<"/">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <Home searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Home({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  let session: Session | null;
  try {
    session = await getSession();
  } catch (error) {
    if (error instanceof ConfigError) return <Landing setupError={error.message} />;
    throw error;
  }
  const { error } = await searchParams;
  return session ? (
    guarded(() => SignedIn({ session }), { path: "/", mode: session.access === "org" ? "org" : "personal" })
  ) : (
    <Landing
      error={typeof error === "string" ? error : undefined}
      featured={getFeatured()}
      gitlab={!!getConfig().gitlab}
      gitlabLookups={gitlabLookupsOn()}
    />
  );
}

async function SignedIn({ session }: { session: Session }) {
  if (session.access === "personal") return PersonalHome({ session });
  const [viewer, orgs] = await Promise.all([getViewer(session), getViewerOrgs(session)]);
  const gitlab = session.provider === "gitlab";
  // A GitHub App decides which organizations show; a GitLab sign-in just lists its groups.
  const githubApp = gitlab ? null : getConfig().githubApp;
  return (
    <>
      <SiteHeader session={session} viewer={viewer} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        <section className="flex flex-col gap-6 py-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="display text-[clamp(44px,7vw,80px)]">Hey {(viewer.name ?? viewer.login).split(" ")[0]}.</h1>
            <p className="mt-2 text-lg text-[var(--muted)]">
              Your year is ready to unwrap. Pick an organization, or open your own wrap across everything you worked on.
            </p>
          </div>
          <Link
            href="/me"
            className="inline-flex h-14 shrink-0 items-center gap-3 rounded-full bg-vermilion px-7 text-lg font-semibold text-white"
          >
            <LogoMark className="size-6" /> Unwrap my year
          </Link>
        </section>

        {orgs.length === 0 ? (
          <Panel className="p-8">
            <h2 className="display text-3xl">{gitlab ? "No groups yet" : "No organizations yet"}</h2>
            {gitlab ? (
              <p className="mt-2 text-[var(--muted)]">
                You&apos;re not a member of any GitLab group this deployment allows. Your own wrap works anyway: unwrap your year above.
              </p>
            ) : githubApp ? (
              <>
                <p className="mt-2 text-[var(--muted)]">
                  None of your organizations has added Org Wrapped yet. An owner adds it in a minute and chooses which repositories it may
                  read, read-only. Members can ask an owner to.
                </p>
                <a
                  href={githubApp.installUrl}
                  className="mt-5 inline-flex h-12 items-center rounded-full bg-[var(--fg)] px-6 font-semibold text-[var(--bg)]"
                >
                  Add Org Wrapped to an organization
                </a>
              </>
            ) : (
              <p className="mt-2 text-[var(--muted)]">
                You&apos;re not a member of any organization this deployment allows, or the organization hasn&apos;t approved this app. Org
                owners can approve it on GitHub under Settings → Third-party access.
              </p>
            )}
          </Panel>
        ) : (
          <>
            <h2 className="display mb-4 text-3xl">{gitlab ? "Your groups" : "Your organizations"}</h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {orgs.map((org) => (
                <li key={org.login}>
                  <Panel className="flex h-full flex-col gap-5 p-5">
                    <div className="flex items-center gap-3">
                      <Avatar src={org.avatarUrl} alt="" size={48} className="rounded-xl" />
                      <div>
                        <div className="font-semibold">{org.name ?? org.login}</div>
                        <div className="text-sm text-[var(--muted)]">
                          {githubApp ? "Org Wrapped added" : org.viewerCanAdminister ? "Owner" : "Member"}
                        </div>
                      </div>
                    </div>
                    <div className="mt-auto flex flex-wrap gap-2">
                      <Link
                        href={`/org/${org.login}`}
                        className="inline-flex h-11 items-center rounded-full bg-[var(--fg)] px-5 text-sm font-semibold text-[var(--bg)]"
                      >
                        Team dashboard
                      </Link>
                      <Link
                        href={`/org/${org.login}/${viewer.login}`}
                        className="inline-flex h-11 items-center rounded-full border border-[var(--line)] px-5 text-sm font-semibold hover:border-[var(--fg)]"
                      >
                        My wrap here
                      </Link>
                    </div>
                  </Panel>
                </li>
              ))}
            </ul>
            <Panel className="mt-8 p-6">
              <h2 className="display text-3xl">Open a teammate&apos;s wrap</h2>
              <p className="mt-1 mb-5 text-[var(--muted)]">Type their {gitlab ? "GitLab" : "GitHub"} username.</p>
              <OpenWrapForm orgs={orgs.map((o) => o.login)} provider={session.provider} />
            </Panel>
          </>
        )}
        <MakerCoffee className="mt-16" />
      </main>
      <SiteFooter />
    </>
  );
}

/** Signed in with read:user only: their own wrap, and a way to connect an org later. */
async function PersonalHome({ session }: { session: Session }) {
  const viewer = await getViewer(session);
  const first = (viewer.name ?? viewer.login).split(" ")[0];
  return (
    <>
      <SiteHeader session={session} viewer={viewer} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        <section className="grid items-center gap-10 py-10 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h1 className="display text-[clamp(52px,8vw,96px)]">
              {first}, your year is <span className="text-vermilion">ready.</span>
            </h1>
            <p className="mt-4 max-w-xl text-lg text-[var(--muted)]">
              Built from your public GitHub activity: commits, pull requests, reviews and the hours you kept. Press play and turn the sound
              up.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/me"
                className="inline-flex h-14 items-center gap-3 rounded-full bg-vermilion px-7 text-lg font-semibold text-white"
              >
                <LogoMark className="size-6" /> Unwrap my year
              </Link>
              <Link
                href={`/me?year=${new Date().getUTCFullYear() - 1}`}
                className="inline-flex h-14 items-center rounded-full border border-[var(--line)] px-7 text-lg font-semibold hover:border-[var(--fg)]"
              >
                Last year&apos;s wrap
              </Link>
            </div>
          </div>
          <Panel className="p-7">
            <h2 className="display text-3xl">Want the full picture?</h2>
            <p className="mt-2 text-[var(--muted)]">
              Private repositories and your team&apos;s dashboard need organization access: GitHub&apos;s read:org and repo permissions. The
              app only ever reads.
            </p>
            <a
              href="/api/auth/login?provider=github"
              className="mt-5 inline-flex h-12 items-center rounded-full bg-[var(--fg)] px-6 font-semibold text-[var(--bg)]"
            >
              Connect my organization
            </a>
          </Panel>
        </section>
        <MakerCoffee className="mt-16" />
      </main>
      <SiteFooter />
    </>
  );
}
