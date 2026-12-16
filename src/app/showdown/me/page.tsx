import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loader } from "@/components/loader";
import { MakerCoffee } from "@/components/maker-coffee";
import { VersusShare } from "@/components/versus-share";
import { signInPath } from "@/lib/auth/return-to";
import { getGitHubSession } from "@/lib/auth/session";
import { ordinal } from "@/lib/showdown/logic";
import { trophiesOf } from "@/lib/showdown/service";
import { scoreText, shareLine, showdownPageLives, type Trophy } from "@/lib/showdown/trophies";

export const metadata = {
  title: "Your showdown trophies",
  description: "Every showdown you played: your place, nickname, awards and badges, ready to share.",
};

export default function TrophiesPage() {
  return (
    <main className="min-h-dvh bg-ink text-paper">
      <div className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-10 sm:px-5 sm:py-14">
        <Link href="/showdown" className="font-mono text-sm text-paper/60 hover:text-paper">
          ← Showdowns
        </Link>
        <header className="flex flex-col gap-3">
          <p className="font-mono text-sm text-sun">$ git showdown --trophies</p>
          <h1 className="display text-[clamp(48px,11vw,88px)] leading-[0.9]">Your trophies</h1>
          <p className="max-w-md text-paper/70">
            Every showdown you played: your place, nickname, awards and badges. Share any card to your status.
          </p>
        </header>
        <Suspense
          fallback={<Loader title="Opening the trophy cabinet…" steps={["Finding your showdowns…", "Polishing the medals…"]} tone="dark" />}
        >
          <Cabinet />
        </Suspense>
        <MakerCoffee className="mt-6" />
      </div>
    </main>
  );
}

async function Cabinet() {
  await connection();
  const session = await getGitHubSession();
  if (!session) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-[28px] border-2 border-dashed border-sun/50 px-6 py-12 text-center">
        <p className="display text-3xl">Claim your awards</p>
        <p className="max-w-sm text-paper/70">
          Played in a showdown, or did someone add you by username? Sign in with that GitHub account to see your places, awards and badges.
        </p>
        <a
          href={signInPath("/showdown/me", "personal", false, "github")}
          className="inline-flex h-14 items-center rounded-full bg-vermilion px-7 text-lg font-bold text-white transition hover:brightness-110"
        >
          Sign in with GitHub →
        </a>
      </div>
    );
  }

  const trophies = await trophiesOf(session.login);
  if (!trophies) return <p className="text-paper/70">Showdowns aren&apos;t switched on here yet.</p>;
  if (trophies.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-[28px] border-2 border-dashed border-white/15 px-6 py-12 text-center">
        <p className="display text-3xl">No trophies yet, @{session.login}</p>
        <p className="max-w-sm text-paper/70">
          Trophies land here when a showdown you played finishes. Played under another GitHub account? Sign in with that one.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/showdown" className="inline-flex h-12 items-center rounded-full bg-vermilion px-6 font-bold text-white">
            Find a showdown →
          </Link>
          <a
            href={signInPath("/showdown/me", "personal", false, "github") + "&switch=1"}
            className="inline-flex h-12 items-center rounded-full bg-white/10 px-6 font-bold ring-1 ring-white/20"
          >
            Switch account
          </a>
        </div>
      </div>
    );
  }

  const won = trophies.reduce((n, t) => n + t.awards.length, 0);
  return (
    <section className="flex flex-col gap-8" aria-label="Your showdowns">
      <p className="font-mono text-sm text-paper/70">
        @{session.login} · {trophies.length} {trophies.length === 1 ? "showdown" : "showdowns"} · {won} {won === 1 ? "award" : "awards"}
      </p>
      {trophies.map((t) => (
        <TrophyEntry key={t.code} trophy={t} />
      ))}
    </section>
  );
}

function TrophyEntry({ trophy: t }: { trophy: Trophy }) {
  const pageLives = showdownPageLives(t);
  return (
    <article className="flex flex-col gap-4 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/10 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="display text-3xl">
          {pageLives ? (
            <Link href={`/s/${t.code}`} className="hover:text-sun">
              {t.name}
            </Link>
          ) : (
            t.name
          )}
        </h2>
        <span className="font-mono text-sm text-paper/60">
          {ordinal(t.place)} of {t.of} · {scoreText(t)}
        </span>
      </div>
      <p className="text-sun">{t.nickname.title}</p>
      <div className="flex flex-wrap gap-2">
        {t.badges.map((b) => (
          <span key={b.id} className="rounded-full bg-white/[0.06] px-3 py-1 text-sm font-semibold ring-1 ring-white/10">
            {b.emoji} {b.title}
          </span>
        ))}
        {t.awards.map((a) => (
          <span key={a.id} className="rounded-full bg-sun px-3 py-1 text-sm font-bold text-ink">
            {a.emoji} {a.title} · {a.detail}
          </span>
        ))}
      </div>
      <VersusShare
        imageHref={`/api/card/showdown/${t.code}/${t.login}`}
        fileName={`showdown-${t.code}-${t.login}`}
        text={shareLine(t)}
        title="Share your card"
        blurb="Put it on your WhatsApp status."
        label={`Your card from ${t.name}`}
        link={pageLives ? `/s/${t.code}` : "/showdown"}
      />
    </article>
  );
}
