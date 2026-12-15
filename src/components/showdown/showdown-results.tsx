/* eslint-disable @next/next/no-img-element -- GitHub avatars, already sized by GitHub. */
import Link from "next/link";
import { isVerified, ordinal, type RankedPlayer, type Results, type Showdown } from "@/lib/showdown/logic";
import { VerifiedMark } from "./showdown-lobby";
import { InviteButton } from "./showdown-live";

const avatar = (p: RankedPlayer, size: number) => `${p.avatarUrl}${p.avatarUrl.includes("?") ? "&" : "?"}s=${size * 2}`;

function scoreLabel(showdown: Showdown, p: RankedPlayer): string {
  if (showdown.mode === "sprint") return `${p.score.toLocaleString("en")} pts`;
  return `${p.score.toLocaleString("en")} contributions`;
}

function detail(showdown: Showdown, p: RankedPlayer): string {
  if (showdown.mode === "sprint" && p.sprint)
    return `${p.sprint.commits} commits · ${p.sprint.pullRequests} PRs · ${p.sprint.reviews} reviews`;
  return `${p.stats.longestStreak}-day streak · ${p.stats.activeDays} active days`;
}

/**
 * After the reveal. Rows flip in from the bottom up (last place first) and the podium lands last,
 * so the page itself is the reveal.
 */
export function ShowdownResults({ showdown, results, viewer }: { showdown: Showdown; results: Results; viewer: string | null }) {
  const { ranking, awards } = results;
  const podium = ranking.slice(0, 3);
  const rest = ranking.slice(3);
  const me = viewer ? ranking.find((p) => p.login.toLowerCase() === viewer.toLowerCase()) : undefined;
  // Delays: the rest of the table counts up from last place, then the podium (3rd, 2nd, 1st).
  const step = Math.min(220, 2400 / Math.max(1, rest.length));
  const podiumStart = rest.length * step + 300;
  const podiumDelay = (place: number) => podiumStart + (3 - Math.min(place, 3)) * 700;
  const order = [podium[1], podium[0], podium[2]].filter(Boolean);
  const shareText = me
    ? `I came ${ordinal(me.place)} of ${ranking.length} in "${showdown.name}" on GitHub, nickname: ${me.nickname.title} 🏆`
    : `The results are in for "${showdown.name}" 🏆`;

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center gap-12 px-5 py-14 sm:py-20">
      <header className="flex flex-col items-center gap-3 text-center">
        <p className="font-mono text-sm text-sun">showdown · {showdown.code} · results are in</p>
        <h1 className="display text-[clamp(40px,8vw,76px)] leading-[0.95]">{showdown.name}</h1>
        <p className="text-paper/60">
          {ranking.length} {ranking.length === 1 ? "dev" : "devs"} · {showdown.mode === "sprint" ? "Sprint" : `${showdown.year} so far`} ·
          started by @{showdown.createdBy}
        </p>
      </header>

      {ranking.length === 0 ? (
        <p className="rounded-3xl border-2 border-dashed border-white/15 px-6 py-10 text-center text-paper/60">
          Nobody joined this one. Start another and share the link early.
        </p>
      ) : (
        <>
          <section aria-label="Podium" className="flex w-full items-end justify-center gap-3 sm:gap-5">
            {order.map((p) => (
              <PodiumStep key={p.login} player={p} showdown={showdown} delay={podiumDelay(p.place)} />
            ))}
          </section>

          {me && (
            <p
              className="showdown-rise rounded-full bg-sun px-6 py-3 text-center font-bold text-ink"
              style={{ animationDelay: `${podiumDelay(1) + 600}ms` }}
            >
              You came {ordinal(me.place)} of {ranking.length} · {me.nickname.title}
            </p>
          )}

          {rest.length > 0 && (
            <ol className="flex w-full flex-col gap-2" aria-label="The rest of the leaderboard">
              {rest.map((p, i) => (
                <li
                  key={p.login}
                  className={`showdown-rise flex items-center gap-4 rounded-2xl px-4 py-3 ring-1 ${
                    p.login === me?.login ? "bg-sun/15 ring-sun" : "bg-white/[0.04] ring-white/10"
                  }`}
                  style={{ animationDelay: `${(rest.length - 1 - i) * step}ms` }}
                >
                  <span className="display w-10 text-right text-2xl text-paper/60">{p.place}</span>
                  <img src={avatar(p, 40)} alt="" width={40} height={40} className="rounded-full bg-white/10" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">
                      @{p.login} {isVerified(p) && <VerifiedMark />}
                    </span>
                    <span className="truncate text-sm text-sun">{p.nickname.title}</span>
                  </span>
                  <span className="text-right">
                    <span className="tabular block font-bold">{scoreLabel(showdown, p)}</span>
                    <span className="hidden text-xs text-paper/50 sm:block">{detail(showdown, p)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}

          {awards.length > 0 && (
            <section className="flex w-full flex-col gap-4">
              <h2 className="display text-center text-3xl">Side prizes</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {awards.map((a) => (
                  <div key={a.id} className="flex items-center gap-4 rounded-2xl bg-white/[0.04] p-4 ring-1 ring-white/10">
                    <span className="text-3xl" aria-hidden="true">
                      {a.emoji}
                    </span>
                    <span className="flex flex-col">
                      <span className="font-bold">{a.title}</span>
                      <span className="text-sm text-paper/70">
                        @{a.login} · {a.detail}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <InviteButton text={shareText} label="Share the results" />
            <a
              href={`/api/card/showdown/${showdown.code}`}
              download={`showdown-${showdown.code}.png`}
              className="inline-flex h-12 items-center rounded-full bg-white/10 px-6 font-bold ring-1 ring-white/20"
            >
              Save the podium card
            </a>
            <Link
              href={`/showdown/new?name=${encodeURIComponent(rematchName(showdown.name))}&mode=${showdown.mode}`}
              className="inline-flex h-12 items-center rounded-full bg-vermilion px-6 font-bold text-white"
            >
              Rematch →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

function PodiumStep({ player, showdown, delay }: { player: RankedPlayer; showdown: Showdown; delay: number }) {
  const first = player.place === 1;
  const height = first ? "h-40 sm:h-48" : player.place === 2 ? "h-28 sm:h-36" : "h-20 sm:h-28";
  const medal = ["🥇", "🥈", "🥉"][player.place - 1] ?? "🏅";
  const size = first ? 88 : 68;
  return (
    <div className="showdown-drop flex w-[31%] max-w-52 flex-col items-center gap-2 text-center" style={{ animationDelay: `${delay}ms` }}>
      {first && (
        <span className="text-4xl" aria-hidden="true">
          👑
        </span>
      )}
      <img
        src={avatar(player, size)}
        alt=""
        width={size}
        height={size}
        className={`rounded-full bg-white/10 ring-4 ${first ? "ring-sun" : "ring-white/20"}`}
      />
      <span className="w-full truncate font-bold">
        @{player.login} {isVerified(player) && <VerifiedMark />}
      </span>
      <span className="w-full text-sm leading-tight text-sun">{player.nickname.title}</span>
      <span className="tabular text-xs text-paper/60">{scoreLabel(showdown, player)}</span>
      <div
        className={`mt-1 flex w-full items-start justify-center rounded-t-2xl pt-3 ${height} ${first ? "bg-sun text-ink" : "bg-white/10"}`}
      >
        <span className="display text-4xl">
          <span aria-hidden="true">{medal}</span>
          <span className="sr-only">{ordinal(player.place)}</span>
        </span>
      </div>
    </div>
  );
}

/** "Flutter Devs" → "Flutter Devs · Round 2"; "… · Round 2" → "… · Round 3". */
export function rematchName(name: string): string {
  const m = name.match(/^(.*) · Round (\d+)$/);
  const next = m ? `${m[1]} · Round ${Number(m[2]) + 1}` : `${name} · Round 2`;
  return next.slice(0, 60);
}
