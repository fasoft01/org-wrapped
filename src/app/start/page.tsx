import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand";
import { InAppBrowserNote } from "@/components/in-app-browser";
import { UsernameForm } from "@/components/landing/username-form";
import { GitHubIcon, GitLabIcon } from "@/components/ui";
import { getConfig } from "@/lib/config";
import { gitlabLookupsOn } from "@/lib/data";

export const metadata = { title: "Get your wrap" };

/** Two ways to a wrap: type a username (instant, public), or sign in (private work and team ranks too). */
export default function StartPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <Start />
    </Suspense>
  );
}

/** Reads the deployment's settings (is sign-in a GitHub App?) per request: the image is built without them. */
async function Start() {
  await connection();
  const { githubApp: app, gitlab } = getConfig();
  const gitlabLookups = gitlabLookupsOn();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
      <Link href="/" className="flex items-center gap-2.5 self-start" aria-label="Org Wrapped home">
        <LogoMark />
        <span className="display text-2xl">Org Wrapped</span>
      </Link>

      <div>
        <h1 className="display text-[clamp(44px,8vw,80px)]">How do you want to unwrap?</h1>
        <p className="mt-2 text-lg text-[var(--muted)]">
          Both give you the full story, music and share card. Sign in only if you want more.
        </p>
      </div>

      <InAppBrowserNote />

      <div className="grid gap-5 md:grid-cols-2">
        <section aria-labelledby="quick" className="flex flex-col gap-4 rounded-3xl bg-ink p-6 text-paper sm:p-8">
          <span className="font-mono text-xs font-bold tracking-widest text-sun">⚡ QUICKEST</span>
          <h2 id="quick" className="display text-4xl">
            Just your username
          </h2>
          <ul className="flex flex-col gap-1.5 text-paper/80">
            <li>• No sign-in, nothing to approve</li>
            <li>• Ready in seconds</li>
            <li>• Public {gitlabLookups ? "GitHub or GitLab" : "GitHub"} activity only</li>
          </ul>
          <div className="mt-auto [&_label]:text-paper/80">
            <UsernameForm label={gitlabLookups ? "Your username:" : "Your GitHub username:"} gitlab={gitlabLookups} />
          </div>
        </section>

        <section
          aria-labelledby="full"
          className="flex flex-col gap-4 rounded-3xl border-2 border-[var(--fg)] bg-[var(--surface)] p-6 sm:p-8"
        >
          <span className="font-mono text-xs font-bold tracking-widest text-vermilion">🔐 THE FULL PICTURE</span>
          <h2 id="full" className="display text-4xl">
            Sign in with GitHub
          </h2>
          <ul className="flex flex-col gap-1.5 text-[var(--muted)]">
            <li>• Counts your private work too</li>
            <li>
              • {app ? "Read-only, enforced by GitHub: it can never change anything" : "Read-only: the app can never change anything"}
            </li>
            {app && <li>• Team views where your organization added Org Wrapped</li>}
            <li>• Uses your browser&apos;s GitHub sign-in if you have one</li>
          </ul>
          <div className="mt-auto flex flex-col gap-3">
            <a
              href="/api/auth/login?provider=github&mode=personal"
              className="inline-flex h-14 items-center justify-center gap-3 rounded-full bg-vermilion px-6 text-lg font-semibold text-white transition hover:-translate-y-0.5"
            >
              <GitHubIcon /> Sign in for my wrap
            </a>
            {app ? (
              <a
                href={app.installUrl}
                className="inline-flex h-12 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] px-6 font-semibold transition hover:border-[var(--fg)]"
              >
                Add Org Wrapped to my organization
              </a>
            ) : (
              <>
                <a
                  href="/api/auth/login?provider=github"
                  className="inline-flex h-12 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] px-6 font-semibold transition hover:border-[var(--fg)]"
                >
                  Sign in with my organization
                </a>
                <p className="text-center text-sm text-[var(--muted)]">
                  Organization sign-in adds team leaderboards, projects and your rank.
                </p>
              </>
            )}
            <a href="/api/auth/login?provider=github&switch=1" className="text-center text-sm font-semibold underline underline-offset-4">
              Use a different GitHub account (e.g. your work one)
            </a>
          </div>
        </section>
      </div>

      {gitlab && (
        <section
          aria-labelledby="gitlab"
          className="flex flex-col gap-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8"
        >
          <div>
            <h2 id="gitlab" className="display text-3xl">
              Work on GitLab?
            </h2>
            <p className="mt-1 text-[var(--muted)]">
              Your wrap and your group&apos;s leaderboard from GitLab
              {gitlab.url === "https://gitlab.com" ? "" : ` (${new URL(gitlab.url).host})`}. Read-only: it can never change anything.
            </p>
          </div>
          <a
            href="/api/auth/login?provider=gitlab"
            className="inline-flex h-14 shrink-0 items-center justify-center gap-3 rounded-full bg-[var(--fg)] px-6 text-lg font-semibold text-[var(--bg)] transition hover:-translate-y-0.5"
          >
            <GitLabIcon /> Continue with GitLab
          </a>
        </section>
      )}

      <p className="text-center text-sm text-[var(--muted)]">
        Just looking?{" "}
        <Link href="/demo" className="font-semibold text-[var(--fg)] underline underline-offset-4">
          Play the demo
        </Link>{" "}
        first.
      </p>
    </main>
  );
}
