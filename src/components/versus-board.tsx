import Link from "next/link";
import type { Wrap } from "@/lib/wrap";
import { barSplit, compareWraps, type VersusRow } from "@/lib/wrap/versus";
import { LogoMark } from "./brand";
import { CopyLink } from "./copy-link";
import { VersusForm } from "./versus-form";
import { TrackWrapStart } from "./live/track-wrap-start";

const fmt = (r: VersusRow, v: number) => (r.unit === "percent" ? `${v}%` : v.toLocaleString("en"));

/** The match-up: both contenders, the verdict, and every stat as a tug of war. */
export function VersusBoard({ left, right, year }: { left: Wrap; right: Wrap; year: number }) {
  const v = compareWraps(left, right);
  const name = (w: Wrap) => w.user.name ?? w.user.login;
  const verdict =
    v.winner === "tie"
      ? `A dead heat, ${v.score.a}–${v.score.b}`
      : `@${(v.winner === "a" ? left : right).user.login} wins ${Math.max(v.score.a, v.score.b)}–${Math.min(v.score.a, v.score.b)}`;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
      <TrackWrapStart kind="versus" />
      <header className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Org Wrapped home">
          <LogoMark />
          <span className="display text-2xl">Org Wrapped</span>
        </Link>
        <span className="font-mono text-sm text-paper/60">head to head · {year}</span>
      </header>

      <section aria-label="Contenders" className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
        {[left, right].map((w, i) => (
          <Link
            key={w.user.login}
            href={`/u/${w.user.login}?year=${year}`}
            className={`group flex flex-col items-center gap-3 text-center ${i === 1 ? "order-3" : ""}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${w.user.avatarUrl}${w.user.avatarUrl.includes("?") ? "&" : "?"}s=240`}
              alt=""
              className={`size-20 rounded-full ring-4 transition group-hover:scale-105 sm:size-32 ${i === 0 ? "ring-vermilion" : "ring-cobalt"}`}
            />
            <div className="min-w-0">
              <div className="display truncate text-xl sm:text-4xl">{name(w)}</div>
              <div className="truncate font-mono text-xs text-paper/60 sm:text-sm">@{w.user.login}</div>
              <div className={`mt-1 truncate text-xs font-semibold sm:text-sm ${i === 0 ? "text-vermilion" : "text-[#8ea0ff]"}`}>
                {w.nickname.title}
              </div>
            </div>
          </Link>
        ))}
        <div className="order-2 flex flex-col items-center">
          <span className="display text-5xl text-sun sm:text-8xl">VS</span>
        </div>
      </section>

      <p className="display text-center text-3xl text-sun sm:text-5xl" role="status">
        {verdict}
      </p>

      <section aria-label="Stats" className="flex flex-col gap-5 rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10 sm:p-8">
        {[...v.rows, ...v.context].map((r) => {
          const split = barSplit(r.a, r.b);
          const scored = v.rows.includes(r);
          return (
            <div key={r.label}>
              <div className="mb-2 grid grid-cols-[1fr_auto_1fr] items-baseline gap-3">
                <span className={`display tabular text-2xl sm:text-4xl ${r.winner === "a" ? "text-paper" : "text-paper/45"}`}>
                  {r.winner === "a" && <span className="mr-1.5 text-base text-vermilion">▲</span>}
                  {fmt(r, r.a)}
                </span>
                <span className="text-center font-mono text-xs text-paper/60 sm:text-sm">
                  {r.label}
                  {!scored && " · not scored"}
                </span>
                <span className={`display tabular text-right text-2xl sm:text-4xl ${r.winner === "b" ? "text-paper" : "text-paper/45"}`}>
                  {fmt(r, r.b)}
                  {r.winner === "b" && <span className="ml-1.5 text-base text-[#8ea0ff]">▲</span>}
                </span>
              </div>
              <div className="flex h-3 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <div className="h-full bg-vermilion" style={{ width: `${split.a}%`, opacity: scored ? 1 : 0.5 }} />
                <div className="h-full bg-cobalt" style={{ width: `${split.b}%`, opacity: scored ? 1 : 0.5 }} />
              </div>
            </div>
          );
        })}
      </section>

      <section className="flex flex-col items-center gap-3 text-center">
        <CopyLink label="Copy the link to this match-up" />
        <p className="max-w-lg text-sm text-paper/60">
          Public GitHub activity for {year}. Contributions include private work only when the person shows it on their profile.
        </p>
      </section>

      <section aria-label="Rematch" className="rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10 sm:p-6">
        <h2 className="display mb-4 text-2xl">Rematch</h2>
        <VersusForm tone="dark" />
      </section>
    </main>
  );
}
