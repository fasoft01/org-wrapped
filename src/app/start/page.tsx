import Link from "next/link";
import { LogoMark } from "@/components/brand";
import { InAppBrowserNote } from "@/components/in-app-browser";
import { UsernameForm } from "@/components/landing/username-form";
import { GitHubIcon } from "@/components/ui";

export const metadata = { title: "Get your wrap" };

/** Two ways to a wrap: type a username (instant, public), or sign in (private work and team ranks too). */
export default function StartPage() {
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
            <li>• Public GitHub activity only</li>
          </ul>
          <div className="mt-auto [&_label]:text-paper/80">
            <UsernameForm label="Your GitHub username:" />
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
            <li>• Read-only: the app can never change anything</li>
            <li>• Uses your browser&apos;s GitHub sign-in if you have one</li>
          </ul>
          <div className="mt-auto flex flex-col gap-3">
            <a
              href="/api/auth/login?mode=personal"
              className="inline-flex h-14 items-center justify-center gap-3 rounded-full bg-vermilion px-6 text-lg font-semibold text-white transition hover:-translate-y-0.5"
            >
              <GitHubIcon /> Sign in for my wrap
            </a>
            <a
              href="/api/auth/login"
              className="inline-flex h-12 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] px-6 font-semibold transition hover:border-[var(--fg)]"
            >
              Sign in with my organization
            </a>
            <p className="text-center text-sm text-[var(--muted)]">Organization sign-in adds team leaderboards, projects and your rank.</p>
            <a href="/api/auth/login?switch=1" className="text-center text-sm font-semibold underline underline-offset-4">
              Use a different GitHub account (e.g. your work one)
            </a>
          </div>
        </section>
      </div>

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
