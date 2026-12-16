import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { MakerCoffee } from "@/components/maker-coffee";
import { TimeLeft } from "@/components/showdown/showdown-live";
import { listShowdowns, type ShowdownSummary } from "@/lib/showdown/service";

export const metadata = {
  title: "Showdowns",
  description: "GitHub leaderboards for dev groups. Join one, watch it live, or start your own.",
};

export default function ShowdownsPage() {
  return (
    <main className="min-h-dvh bg-ink text-paper">
      <div className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-10 sm:px-5 sm:py-14">
        <Link href="/" className="font-mono text-sm text-paper/60 hover:text-paper">
          ← Org Wrapped
        </Link>
        <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-3">
            <p className="font-mono text-sm text-sun">$ git showdown --list</p>
            <h1 className="display text-[clamp(48px,11vw,88px)] leading-[0.9]">Showdowns</h1>
            <p className="max-w-md text-paper/70">
              Dev groups racing on GitHub. Jump into one, watch the leaderboard live, or start your own.
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-stretch gap-3 sm:items-end">
            <Link
              href="/showdown/new"
              className="inline-flex h-14 items-center justify-center rounded-full bg-vermilion px-7 text-lg font-bold text-white transition hover:brightness-110 active:scale-[0.98]"
            >
              Start a showdown →
            </Link>
            <Link
              href="/showdown/me"
              className="inline-flex h-12 items-center justify-center rounded-full bg-white/10 px-6 font-bold ring-1 ring-white/20 transition hover:bg-white/15"
            >
              🏆 Your trophies
            </Link>
          </div>
        </header>
        <Suspense fallback={<ListSkeleton />}>
          <Lists />
        </Suspense>
        <MakerCoffee className="mt-6" />
      </div>
    </main>
  );
}

async function Lists() {
  await connection();
  const lists = await listShowdowns();
  if (!lists) return <p className="text-paper/70">Showdowns aren&apos;t switched on here yet.</p>;
  const { live, finished } = lists;
  return (
    <>
      <section className="flex flex-col gap-4" aria-label="Live showdowns">
        <h2 className="flex items-center gap-2.5 font-mono text-sm font-bold tracking-widest text-paper/70 uppercase">
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-vermilion opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-vermilion" />
          </span>
          Live now · {live.length}
        </h2>
        {live.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[28px] border-2 border-dashed border-white/15 px-6 py-12 text-center">
            <span className="text-4xl" aria-hidden="true">
              🏟️
            </span>
            <p className="font-semibold">No showdowns running right now</p>
            <Link href="/showdown/new" className="font-semibold text-sun underline underline-offset-4">
              Start the first one
            </Link>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {live.map((s) => (
              <Card key={s.code} s={s} live />
            ))}
          </ul>
        )}
      </section>

      {finished.length > 0 && (
        <section className="flex flex-col gap-4" aria-label="Finished showdowns">
          <h2 className="font-mono text-sm font-bold tracking-widest text-paper/50 uppercase">Finished · {finished.length}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {finished.map((s) => (
              <Card key={s.code} s={s} live={false} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Card({ s, live }: { s: ShowdownSummary; live: boolean }) {
  const open = live && s.visibility === "public" && s.players < s.maxPlayers;
  return (
    <li>
      <Link
        href={`/s/${s.code}`}
        className={`group flex h-full flex-col gap-4 rounded-[24px] p-5 ring-1 transition hover:-translate-y-0.5 ${
          live ? "bg-white/[0.05] ring-white/10 hover:ring-sun/60" : "bg-white/[0.025] ring-white/[0.06] hover:ring-white/25"
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-paper/75">
            {s.mode === "sprint" ? "Sprint ⚡" : "Year so far"}
          </span>
          {!live ? (
            <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-paper/60">🏁 Finished</span>
          ) : s.visibility === "private" ? (
            <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-paper/75">🔒 Private</span>
          ) : (
            <span className="rounded-full bg-[#3ddc84]/15 px-2.5 py-0.5 text-[#3ddc84]">Open to join</span>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="display text-[28px] leading-[1] text-balance">{s.name}</h3>
          <p className="text-sm text-paper/55">by @{s.createdBy}</p>
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 text-sm">
          <span className="text-paper/70">
            <span className="tabular font-bold text-paper">{s.players}</span> {s.players === 1 ? "dev" : "devs"}
            {live && <span className="text-paper/45"> · </span>}
            {live && (
              <span className="text-sun">
                <TimeLeft endsAt={s.endsAt} />
              </span>
            )}
          </span>
          <span className={`shrink-0 font-bold transition group-hover:translate-x-0.5 ${open ? "text-vermilion" : "text-paper/60"}`}>
            {!live ? "Results →" : open ? "Join →" : "Watch →"}
          </span>
        </div>
      </Link>
    </li>
  );
}

function ListSkeleton() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="h-44 animate-pulse rounded-[24px] bg-white/[0.04]" />
      ))}
    </ul>
  );
}
