import Link from "next/link";
import type { Wrap } from "@/lib/wrap";
import { barSplit, compareWraps, type VersusRow } from "@/lib/wrap/versus";
import { LogoMark } from "./brand";
import { VersusForm } from "./versus-form";
import { VersusShare } from "./versus-share";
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
              <PrivacyBadge shows={i === 0 ? v.privateWork.a : v.privateWork.b} />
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
                  {r.note && ` · ${r.note}`}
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

      {(!v.privateWork.a || !v.privateWork.b) && (
        <PrivateWorkNudge
          logins={[left, right].filter((_, i) => !(i === 0 ? v.privateWork.a : v.privateWork.b)).map((w) => w.user.login)}
          rematch={`/vs/${left.user.login}/${right.user.login}?year=${year}&recheck=1`}
        />
      )}

      <VersusShare
        imageHref={`/api/card/vs/${left.user.login}/${right.user.login}?year=${year}`}
        fileName={`${left.user.login}-vs-${right.user.login}-${year}`}
        text={`${verdict} on GitHub in ${year}. Who'd win against you?`}
      />

      <section className="flex flex-col items-center gap-3 text-center">
        <p className="max-w-lg text-sm text-paper/60">
          Public GitHub activity for {year}. Only contributions, streak and active days are scored: they count private work once someone
          shows it on their profile. Commits, PRs, reviews and stars only see public repos, so they&apos;re shown, not scored.
        </p>
      </section>

      <section aria-label="Rematch" className="rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10 sm:p-6">
        <h2 className="display mb-4 text-2xl">Rematch</h2>
        <VersusForm tone="dark" />
      </section>
    </main>
  );
}

function PrivacyBadge({ shows }: { shows: boolean }) {
  return (
    <div
      className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 font-mono text-[10px] sm:text-xs ${
        shows ? "bg-[#3ddc84]/15 text-[#3ddc84]" : "bg-white/10 text-paper/70"
      }`}
    >
      {shows ? "includes private work" : "public work only"}
    </div>
  );
}

/**
 * Asks whoever's private work isn't counted to show it. GitHub has no API for the setting, so
 * this links to it; the rematch fetches their year again instead of reusing the cached one.
 */
function PrivateWorkNudge({ logins, rematch }: { logins: string[]; rematch: string }) {
  const who = logins.map((l) => `@${l}`).join(" and ");
  return (
    <section aria-label="Count private work" className="rounded-3xl bg-sun/10 p-5 ring-1 ring-sun/30 sm:p-6">
      <h2 className="display text-2xl text-sun sm:text-3xl">Make it a fair fight</h2>
      <p className="mt-2 text-sm text-paper/85 sm:text-base">
        {who}
        {logins.length > 1 ? " show" : " shows"} public work only. If most of your code lives in private repos, it isn&apos;t counted yet.
        Turn on <strong>Include private contributions on my profile</strong> on GitHub, then rematch.
      </p>
      <p className="mt-2 text-xs text-paper/60 sm:text-sm">
        It only adds green squares to your public profile: repository names, code and commit messages stay private.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a
          href="https://github.com/settings/profile"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center rounded-full bg-sun px-5 font-bold text-ink"
        >
          Turn it on at GitHub
        </a>
        <Link
          href={rematch}
          className="inline-flex min-h-11 items-center rounded-full bg-white/10 px-5 font-bold text-paper ring-1 ring-white/20"
        >
          I turned it on: rematch
        </Link>
      </div>
      <p className="mt-3 text-xs text-paper/50">On GitHub: Settings → Public profile → Contributions &amp; activity.</p>
    </section>
  );
}
