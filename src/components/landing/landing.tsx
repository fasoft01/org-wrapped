import Link from "next/link";
import { VersusForm } from "../versus-form";
import { Featured } from "./featured";
import { UsernameForm } from "./username-form";
import type { ReactNode } from "react";
import { AUTHOR, DEPLOY_VERCEL_URL, REPO_URL } from "@/lib/site";
import { RULES } from "@/lib/wrap";
import { LogoMark } from "../brand";
import { GitHubIcon, GitLabIcon } from "../ui";
import { CommitField } from "../effects/commit-field";
import { CopyBlock } from "./copy-block";
import { LiveSection } from "../live/live-section";
import { MakerCoffee } from "../maker-coffee";

const SIGN_IN_ERRORS: Record<string, string> = {
  denied: "Sign-in was cancelled.",
  state: "The sign-in link expired. Please try again.",
  exchange: "The sign-in wasn't accepted. Check the OAuth app's client ID, secret and callback URL.",
  profile: "Signed in, but your profile didn't come back. Please try again.",
  setup: "Sign-in isn't set up on this site yet. The demo works without it.",
  "gitlab-off": "GitLab sign-in isn't set up on this site.",
};

/** The public face of a deployment: what this is, a live demo, and how to host your own. */
export function Landing({
  error,
  setupError,
  featured = [],
  gitlab = false,
  gitlabLookups = false,
}: {
  error?: string;
  setupError?: string;
  featured?: string[];
  /** Whether this deployment also signs in with GitLab. */
  gitlab?: boolean;
  /** Whether GitLab usernames can be looked up without signing in. */
  gitlabLookups?: boolean;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      {setupError && (
        <div role="status" className="bg-sun px-4 py-2.5 text-center text-sm font-medium text-ink">
          <b>Sign-in isn&apos;t set up yet.</b> <span className="hidden sm:inline">{setupError} </span>
          <span className="sm:hidden">Fill in .env.local to enable it. </span>The demo works without it.
        </div>
      )}
      <Nav />
      <main className="flex-1">
        <Hero error={error} gitlab={gitlab} gitlabLookups={gitlabLookups} />
        <HeadToHead />
        <NicknameMarquee />
        <Featured logins={featured} />
        <LiveSection />
        <Features />
        <HowItWorks />
        <SelfHost />
        <Privacy />
        <Faq />
        <MakerCoffee className="px-4 pb-20 sm:px-6" />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}

// ------------------------------------------------------------------ head to head

function HeadToHead() {
  return (
    <section aria-labelledby="h2h" className="border-y border-[var(--line)] bg-[var(--surface)]">
      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,22rem)_1fr] lg:items-center lg:gap-10">
        <div>
          <p id="h2h" className="font-mono text-xs font-bold tracking-widest text-vermilion">
            HEAD TO HEAD
          </p>
          <p className="mt-1 text-[var(--fg)]">
            Put your year next to a friend&apos;s: commits, streaks, reviews and stars, with a winner.
          </p>
        </div>
        <VersusForm />
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ nav

function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--bg)]/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg">
          <LogoMark className="size-7" />
          <span className="display text-[24px]">Org Wrapped</span>
        </Link>
        <nav aria-label="Sections" className="hidden items-center gap-7 text-sm font-medium text-[var(--muted)] md:flex">
          <Link href="/live" className="flex items-center gap-1.5 hover:text-[var(--fg)]">
            <span className="size-1.5 rounded-full bg-[#3ddc84]" aria-hidden="true" />
            Live
          </Link>
          <Link href="/showdown" className="hover:text-[var(--fg)]">
            Showdown
          </Link>
          <a href="#features" className="hover:text-[var(--fg)]">
            Features
          </a>
          <a href="#self-host" className="hover:text-[var(--fg)]">
            Self-host
          </a>
          <a href="#privacy" className="hover:text-[var(--fg)]">
            Privacy
          </a>
          <a href="#faq" className="hover:text-[var(--fg)]">
            FAQ
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <a
            href={REPO_URL}
            className="hidden h-10 items-center gap-2 rounded-full border border-[var(--line)] px-4 text-sm font-semibold hover:border-[var(--fg)] sm:inline-flex"
          >
            <GitHubIcon className="size-4" /> Star on GitHub
          </a>
          <a
            href="/start"
            className="inline-flex h-10 items-center rounded-full bg-[var(--fg)] px-4 text-sm font-semibold text-[var(--bg)] hover:opacity-90"
          >
            Get my wrap
          </a>
        </div>
      </div>
    </header>
  );
}

// ----------------------------------------------------------------- hero

function Hero({ error, gitlab, gitlabLookups }: { error?: string; gitlab: boolean; gitlabLookups: boolean }) {
  return (
    <section className="relative overflow-hidden">
      {/* A living contribution graph; faded out where the headline sits. */}
      <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.6),transparent_38%)] lg:[mask-image:linear-gradient(to_right,transparent_32%,black_68%)]">
        <CommitField />
      </div>
      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:pt-20">
        <div className="animate-rise">
          <a
            href={REPO_URL}
            className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] py-1.5 pr-3.5 pl-1.5 text-[13px] font-medium whitespace-nowrap hover:border-[var(--fg)] sm:text-sm"
          >
            <span className="rounded-full bg-vermilion px-2.5 py-0.5 text-xs font-bold text-white">Open source</span>
            <span className="truncate">MIT · self-hosted · no database</span>
          </a>
          <h1 className="display mt-6 text-[clamp(56px,9vw,112px)] [text-wrap:balance]">
            Your team&apos;s year in code, <span className="text-vermilion">wrapped.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-[var(--muted)] sm:text-xl">
            A story of your year on GitHub: commits, reviews, your power hour, the late nights and the nickname you earned, scored by its
            own soundtrack. Sign in with your organization and every developer on the team gets one, plus a dashboard.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <a
              href="/start"
              className="inline-flex h-14 items-center justify-center gap-3 rounded-full bg-vermilion px-7 text-lg font-semibold text-white shadow-[0_10px_30px_-10px_var(--color-vermilion)] transition hover:-translate-y-0.5"
            >
              <GitHubIcon /> Get my personal wrap
            </a>
            <Link
              href="/demo"
              className="inline-flex h-14 items-center justify-center gap-3 rounded-full border border-[var(--line)] bg-[var(--bg)] px-7 text-lg font-semibold transition hover:border-[var(--fg)]"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
              Play the demo
            </Link>
          </div>
          <UsernameForm gitlab={gitlabLookups} />
          <p className="mt-4 text-sm text-[var(--muted)]">
            Personal wraps only ask GitHub for your public profile, with no access to code. Running a team?{" "}
            <a href="/api/auth/login?provider=github" className="font-semibold text-[var(--fg)] underline underline-offset-4">
              Sign in with your organization
            </a>
            .
          </p>
          {gitlab && (
            <a
              href="/api/auth/login?provider=gitlab"
              className="mt-4 inline-flex h-12 items-center gap-2.5 rounded-full border border-[var(--line)] bg-[var(--bg)] px-5 font-semibold transition hover:border-[var(--fg)]"
            >
              <GitLabIcon /> On GitLab? Continue with GitLab
            </a>
          )}
          {error && SIGN_IN_ERRORS[error] && (
            <p role="alert" className="mt-4 font-semibold text-vermilion">
              {SIGN_IN_ERRORS[error]}
            </p>
          )}
        </div>
        <PhonePreview />
      </div>
    </section>
  );
}

/** A phone frame showing the nickname card, with two cards peeking out behind it. */
function PhonePreview() {
  return (
    <Link
      href="/demo"
      aria-label="Open the demo wrap"
      className="group relative mx-auto block h-[400px] w-full max-w-[330px] sm:h-[560px] sm:max-w-[420px]"
    >
      <div className="absolute top-20 left-0 flex aspect-[9/16] w-[40%] animate-float flex-col rounded-[26px] bg-cobalt p-4 text-white shadow-2xl [--tilt:-5deg] sm:-left-[6%] sm:w-[44%] sm:[--tilt:-11deg]">
        <div className="display text-base sm:text-xl">After hours</div>
        <div className="display mt-auto text-3xl text-sun sm:text-5xl">38%</div>
        <p className="hidden w-[60%] text-xs leading-snug font-semibold sm:block">of commits after 6pm</p>
      </div>
      <div className="absolute top-8 right-0 flex aspect-[9/16] w-[40%] animate-float flex-col items-end rounded-[26px] bg-sun p-4 text-right text-ink shadow-2xl [--tilt:5deg] [animation-delay:1.2s] sm:-right-[6%] sm:w-[44%] sm:[--tilt:10deg]">
        <div className="display text-base sm:text-xl">Power hour</div>
        <div className="mt-auto w-[62%]">
          <MiniClock />
        </div>
        <div className="display text-2xl text-vermilion sm:text-4xl">21:00</div>
      </div>
      <div className="@container absolute top-0 left-1/2 aspect-[9/18.5] w-[50%] -translate-x-1/2 rounded-[42px] bg-ink p-2.5 shadow-[0_40px_80px_-30px_rgba(0,0,0,.6)] transition duration-500 group-hover:-translate-y-2 sm:w-[56%]">
        <div className="relative flex h-full flex-col overflow-hidden rounded-[34px] bg-night p-[9cqw] text-paper">
          <div className="mx-auto mb-[7cqw] h-[9cqw] w-[36cqw] rounded-full bg-black" />
          <div className="flex gap-1">
            {Array.from({ length: 10 }, (_, i) => (
              <div key={i} className={`h-1 flex-1 rounded-full ${i < 9 ? "bg-white" : "bg-white/30"}`} />
            ))}
          </div>
          <p className="display mt-[14cqw] text-[11cqw]">This year, you were</p>
          <div className="display mt-[5cqw] text-[18cqw] leading-[0.88] text-pink">Midnight Committer</div>
          <p className="mt-[7cqw] text-[6.4cqw] leading-snug opacity-80">
            31% of your commits landed between 10pm and 5am. The bugs fear you after dark.
          </p>
          <div className="mt-auto flex flex-wrap gap-[2.5cqw]">
            {["LGTM Dispenser", "Straight to Prod", "Bug Whisperer"].map((b) => (
              <span key={b} className="rounded-full border border-white/60 px-[4.5cqw] py-[1.8cqw] text-[5cqw] font-semibold">
                {b}
              </span>
            ))}
          </div>
          <Equalizer className="absolute right-[9cqw] bottom-[10cqw] h-[8cqw]" />
        </div>
      </div>
    </Link>
  );
}

function MiniClock() {
  const hours = [1, 0, 0, 0, 0, 0, 0, 1, 2, 5, 7, 6, 3, 5, 6, 7, 5, 4, 5, 7, 8, 10, 6, 3];
  return (
    <svg viewBox="0 0 100 100" className="my-3 w-full" aria-hidden="true">
      {hours.map((v, h) => {
        const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
        const r1 = 16;
        const r2 = 16 + v * 3.2;
        return (
          <line
            key={h}
            x1={50 + Math.cos(a) * r1}
            y1={50 + Math.sin(a) * r1}
            x2={50 + Math.cos(a) * r2}
            y2={50 + Math.sin(a) * r2}
            stroke={h === 21 ? "#ff4a1c" : "#121110"}
            strokeWidth="4"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

function Equalizer({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-end gap-[3px] ${className}`} aria-hidden="true">
      {[0, 0.3, 0.15, 0.45].map((d, i) => (
        <span key={i} className="eq-bar w-[3px] rounded-full bg-current" style={{ animationDelay: `${d}s` }} />
      ))}
    </div>
  );
}

// ------------------------------------------------------------- marquee

function NicknameMarquee() {
  const names = RULES.map((r) => r.title);
  return (
    <div
      className="overflow-hidden border-y border-[var(--line)] bg-ink py-5 text-paper"
      aria-label="Some of the nicknames people can earn"
    >
      <div className="marquee flex w-max gap-10">
        {[...names, ...names].map((name, i) => (
          <span key={i} className="display flex items-center gap-10 text-4xl whitespace-nowrap" aria-hidden={i >= names.length}>
            {name}
            <span className="size-3 rounded-full bg-vermilion" />
          </span>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ features

function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
      <SectionHead kicker="Features" title="Everything a year-end wrap should be">
        Real numbers from GitHub, read the way developers actually work, across private repos too.
      </SectionHead>
      <div className="mt-12 grid gap-4 md:grid-cols-6">
        <Tile
          className="bg-vermilion text-white md:col-span-4"
          title="A dashboard for the whole org"
          body="Rank everyone by commits, merged pull requests and reviews. Sort, search and give out team awards for the people who carried the year."
        >
          <MiniLeaderboard />
        </Tile>
        <Tile
          className="bg-sun text-ink md:col-span-2"
          title="Reviews count"
          body="Approvals, change requests and comments on other people's code, so the seniors who unblock everyone get the credit."
        >
          <div className="display mt-4 text-7xl">213</div>
          <div className="text-sm font-semibold">reviews for 7 teammates</div>
        </Tile>
        <Tile
          className="bg-night text-paper md:col-span-2"
          title="After hours, in their timezone"
          body="Commit times are read in each author's own UTC offset, so late nights and weekends are real, not a server's guess."
        >
          <div className="display mt-4 text-7xl text-pink">23:47</div>
          <div className="text-sm opacity-80">latest commit of the year</div>
        </Tile>
        <Tile
          className="bg-cobalt text-white md:col-span-2"
          title="Nicknames they'll put in their bio"
          body="Friday Deployer, LGTM Dispenser, Negative Lines Club, Straight to Prod… each one backed by evidence, with badges for runners-up."
        >
          <div className="mt-4 flex flex-wrap gap-2">
            {["Friday Deployer", "Test Pilot", "Green Squares Addict", "Merge Speedrunner"].map((n) => (
              <span key={n} className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
                {n}
              </span>
            ))}
          </div>
        </Tile>
        <Tile
          className="bg-pink text-ink md:col-span-2"
          title="An original soundtrack"
          body="Five moods composed live in the browser with the Web Audio API. No samples, no licensing, nothing to download."
        >
          <Equalizer className="mt-6 h-12 [&>span]:w-2" />
        </Tile>
        <Tile
          className="border border-[var(--line)] bg-[var(--surface)] md:col-span-3"
          title="Share cards"
          body="Download a share card for the wrap, or copy a one-line summary for the team chat."
        />
        <Tile
          className="border border-[var(--line)] bg-[var(--surface)] md:col-span-3"
          title="Light, fast, accessible"
          body="Keyboard and swipe navigation, reduced-motion support, light and dark themes, and no ad trackers."
        />
      </div>
    </section>
  );
}

function Tile({ className, title, body, children }: { className: string; title: string; body: string; children?: ReactNode }) {
  return (
    <div className={`flex flex-col rounded-3xl p-7 ${className}`}>
      <h3 className="display text-3xl">{title}</h3>
      <p className="mt-2 max-w-md leading-relaxed opacity-85">{body}</p>
      {children && <div className="mt-auto pt-2">{children}</div>}
    </div>
  );
}

function MiniLeaderboard() {
  const rows = [
    ["ruth", 1204, 162, 213],
    ["tendai", 988, 141, 96],
    ["kuda", 731, 97, 154],
  ] as const;
  return (
    <div className="mt-6 overflow-hidden rounded-2xl bg-white text-ink">
      <div className="grid grid-cols-[1.25rem_1fr_repeat(3,3rem)] gap-2 border-b border-ink/10 px-3 py-2 text-[11px] font-semibold text-ink/50 sm:grid-cols-[2rem_1fr_repeat(3,4.5rem)] sm:px-4 sm:text-xs">
        <span>#</span>
        <span>Developer</span>
        <span className="text-right">Commits</span>
        <span className="text-right">Merged</span>
        <span className="text-right">Reviews</span>
      </div>
      {rows.map(([name, c, m, r], i) => (
        <div
          key={name}
          className="tabular grid grid-cols-[1.25rem_1fr_repeat(3,3rem)] items-center gap-2 px-3 py-2.5 text-[13px] sm:grid-cols-[2rem_1fr_repeat(3,4.5rem)] sm:px-4 sm:text-sm"
        >
          <span className="display text-xl text-vermilion">{i + 1}</span>
          <span className="truncate font-semibold">@{name}</span>
          <span className="text-right">{c.toLocaleString("en")}</span>
          <span className="text-right">{m}</span>
          <span className="text-right">{r}</span>
        </div>
      ))}
    </div>
  );
}

// -------------------------------------------------------- how it works

function HowItWorks() {
  const steps = [
    ["Just for you", "Sign in with your public profile only and get your personal wrap straight away. No code access."],
    ["For your team", "Sign in with your organization. Owners see the dashboard and everyone's wraps; members see their own."],
    ["Or host your own", "One click on Vercel or a Docker image on your server, so private repos never leave your infrastructure."],
  ];
  return (
    <section className="border-y border-[var(--line)] bg-[var(--surface)]">
      <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <SectionHead kicker="How it works" title="Three ways to unwrap" />
        <ol className="mt-12 grid gap-10 md:grid-cols-3">
          {steps.map(([title, body], i) => (
            <li key={title} className="relative">
              <span className="display text-8xl text-vermilion">{i + 1}</span>
              <h3 className="display mt-2 text-3xl">{title}</h3>
              <p className="mt-2 leading-relaxed text-[var(--muted)]">{body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ----------------------------------------------------------- self-host

function SelfHost() {
  return (
    <section id="self-host" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
      <div className="grid items-start gap-12 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <SectionHead kicker="Self-host" title="Your org, your server, your data">
            Private repos are private for a reason. Run Org Wrapped yourself and the only services involved are your server and GitHub.
          </SectionHead>
          <ul className="mt-8 flex flex-col gap-3">
            {[
              "Create a GitHub OAuth app with the callback /api/auth/callback",
              "Set four environment variables",
              "Deploy anywhere Node 20 or Docker runs",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <Check />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={DEPLOY_VERCEL_URL}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--fg)] px-6 font-semibold text-[var(--bg)] hover:opacity-90"
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <path d="M12 2 24 22H0z" />
              </svg>
              Deploy to Vercel
            </a>
            <a
              href={`${REPO_URL}#readme`}
              className="inline-flex h-12 items-center rounded-full border border-[var(--line)] px-6 font-semibold hover:border-[var(--fg)]"
            >
              Read the setup guide
            </a>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <CopyBlock
            label="Run locally"
            lines={[
              `git clone ${REPO_URL}.git`,
              "cd org-wrapped && npm install",
              "cp .env.example .env.local",
              "# add your OAuth app's ID and secret, then:",
              "npm run dev",
            ]}
          />
          <CopyBlock label="Docker" lines={["docker build -t org-wrapped .", "docker run -p 3000:3000 --env-file .env org-wrapped"]} />
        </div>
      </div>
    </section>
  );
}

function Check() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="mt-0.5 size-5 shrink-0 text-vermilion"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden="true"
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ------------------------------------------------------------- privacy

function Privacy() {
  const points = [
    ["No database", "Nothing is written to disk. Results live in memory for 15 minutes, then they're gone."],
    [
      "Encrypted session",
      "Your GitHub token sits in an encrypted, httpOnly cookie. Sessions last 2 hours, and signing out revokes the token at GitHub.",
    ],
    [
      "No ad trackers",
      "No cookies beyond sign-in and no third-party scripts. The hosted site counts anonymous page views, cookie-free, and the live globe counts wraps by city, never by name. Check the source: it's all there.",
    ],
    ["Read-only", "The app only reads from GitHub. It never writes, comments or changes a thing."],
  ];
  return (
    <section id="privacy" className="scroll-mt-16 bg-ink text-paper">
      <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <SectionHead kicker="Privacy" title="Built to be trusted with private repos" dark>
          GitHub has no read-only scope for private repositories, so you should be able to see exactly what the app does. That is why
          it&apos;s open source.
        </SectionHead>
        <div className="mt-12 grid gap-px overflow-hidden rounded-3xl bg-white/10 sm:grid-cols-2">
          {points.map(([title, body]) => (
            <div key={title} className="bg-ink p-8">
              <h3 className="display text-3xl text-sun">{title}</h3>
              <p className="mt-2 leading-relaxed text-paper/75">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ----------------------------------------------------------------- faq

function Faq() {
  const items: [string, ReactNode][] = [
    [
      "Which GitHub permissions does it ask for?",
      "A personal wrap asks for read:user only: your public profile and activity. Organization sign-in also asks for read:org and repo, because repo is the only way GitHub lets an app read private repository history. Org Wrapped never writes with it.",
    ],
    [
      "Can anyone get a wrap, or only my team?",
      "Anyone with a GitHub account can get their personal wrap on any deployment. Team dashboards are limited to organization members, and ALLOWED_ORGS can restrict which organizations a deployment serves.",
    ],
    [
      "Who can see whose wrap?",
      "Everyone can see their own wrap. Org owners can see the dashboard and everyone's wraps. Set DASHBOARD_ACCESS=members to open the dashboard to all members.",
    ],
    [
      "How is “after hours” decided?",
      "Each commit's time is read in the author's own timezone and compared with your working hours (08:00 to 18:00, Monday to Friday by default). Change it with WORK_START_HOUR, WORK_END_HOUR and WORK_DAYS.",
    ],
    [
      "Does it work with GitHub Enterprise and SAML SSO?",
      "Yes, for organizations on github.com. Members with SSO authorize the app for the organization once, and the app explains how if it's needed.",
    ],
    [
      "Is the music licensed?",
      "It's original. Every note is synthesised in your browser from patterns in the source code, so there is nothing to license and nothing to download.",
    ],
    [
      "Can I contribute?",
      <>
        Yes, please. New cards, nicknames and soundtracks are all welcome. See CONTRIBUTING.md in the{" "}
        <a className="underline" href={REPO_URL}>
          repository
        </a>
        .
      </>,
    ],
  ];
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-24 sm:px-6">
      <SectionHead kicker="FAQ" title="Questions, answered" center />
      <div className="mt-10 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {items.map(([q, a]) => (
          <details key={q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold">
              {q}
              <span
                className="grid size-8 shrink-0 place-items-center rounded-full border border-[var(--line)] transition group-open:rotate-45"
                aria-hidden="true"
              >
                +
              </span>
            </summary>
            <p className="mt-3 leading-relaxed text-[var(--muted)]">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------ closing

function FinalCta() {
  return (
    <section className="px-4 pb-24 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 overflow-hidden rounded-[36px] bg-vermilion p-10 text-white sm:p-16 md:flex-row md:items-end md:justify-between">
        <h2 className="display max-w-2xl text-[clamp(44px,6vw,80px)]">The year is almost over. Go unwrap it.</h2>
        <div className="flex flex-wrap gap-3">
          <a href="/start" className="inline-flex h-14 items-center gap-2 rounded-full bg-white px-7 text-lg font-semibold text-ink">
            <GitHubIcon /> Get my wrap
          </a>
          <Link href="/demo" className="inline-flex h-14 items-center rounded-full border-2 border-white px-7 text-lg font-semibold">
            Play the demo
          </Link>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-[var(--line)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-[var(--muted)] sm:px-6">
        <div className="flex items-center gap-2.5">
          <LogoMark className="size-6" />
          {/* eslint-disable-next-line @next/next/no-img-element -- a 24 px avatar */}
          <img src="/maker.jpg" alt="" width={24} height={24} className="size-6 rounded-full border border-[var(--line)] object-cover" />
          <span>
            Org Wrapped · MIT licence · Built by <b className="text-[var(--fg)]">{AUTHOR.handle}</b> ({AUTHOR.name})
          </span>
        </div>
        <div className="flex gap-6">
          <a href={REPO_URL} className="hover:text-[var(--fg)]">
            GitHub
          </a>
          <a href={`${REPO_URL}/blob/main/SECURITY.md`} className="hover:text-[var(--fg)]">
            Security
          </a>
          <a href={`${REPO_URL}/blob/main/CONTRIBUTING.md`} className="hover:text-[var(--fg)]">
            Contribute
          </a>
        </div>
      </div>
    </footer>
  );
}

function SectionHead({
  kicker,
  title,
  children,
  dark = false,
  center = false,
}: {
  kicker: string;
  title: string;
  children?: ReactNode;
  dark?: boolean;
  center?: boolean;
}) {
  return (
    <div className={center ? "text-center" : ""}>
      <p className="text-sm font-bold tracking-[0.14em] text-vermilion uppercase">{kicker}</p>
      <h2 className="display mt-3 text-[clamp(40px,5.5vw,64px)] [text-wrap:balance]">{title}</h2>
      {children && (
        <p
          className={`mt-4 max-w-2xl text-lg leading-relaxed ${dark ? "text-paper/70" : "text-[var(--muted)]"} ${center ? "mx-auto" : ""}`}
        >
          {children}
        </p>
      )}
    </div>
  );
}
