/* eslint-disable @next/next/no-img-element -- GitHub avatars, already sized by GitHub. */
import { signInPath } from "@/lib/auth/return-to";
import { isVerified, type Player, type Showdown } from "@/lib/showdown/logic";
import { Countdown, InviteButton, JoinButton, UsernameJoin } from "./showdown-live";

const MODE_LABEL = { year: "Year so far", sprint: "Sprint ⚡" } as const;
const MODE_RULES = {
  year: "Ranked on contributions, then longest streak, then active days. Turn on private contributions in your GitHub profile settings so your private work counts.",
  sprint: "Only what you ship before the reveal counts: 1 point a commit pushed, 3 a pull request opened, 2 a review. Public repos only.",
} as const;

/** Before the reveal: who's in, the countdown, and the way in. Nobody's rank is shown yet. */
export function ShowdownLobby({ showdown, players, viewer }: { showdown: Showdown; players: Player[]; viewer: string | null }) {
  const joined = viewer ? players.some((p) => p.login.toLowerCase() === viewer.toLowerCase()) : false;
  const sorted = [...players].sort((a, b) => a.joinedAt - b.joinedAt);
  const full = !joined && players.length >= showdown.maxPlayers;
  const next = `/s/${showdown.code}`;

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center gap-10 px-5 py-14 text-center sm:py-20">
      <div className="flex flex-col items-center gap-4">
        <p className="font-mono text-sm text-sun">
          showdown · {showdown.code} · {MODE_LABEL[showdown.mode]}
        </p>
        <h1 className="display text-[clamp(40px,8vw,76px)] leading-[0.95]">{showdown.name}</h1>
        <p className="text-paper/60">Started by @{showdown.createdBy}</p>
      </div>

      <div className="flex flex-col items-center gap-2 rounded-3xl bg-white/[0.04] px-10 py-7 ring-1 ring-white/10">
        <p className="font-mono text-xs tracking-[0.2em] text-paper/60 uppercase">Leaderboard drops in</p>
        <p className="display text-[clamp(48px,11vw,96px)] leading-none text-sun">
          <Countdown endsAt={showdown.endsAt} />
        </p>
        <p className="text-sm text-paper/60">
          {new Date(showdown.endsAt).toLocaleString("en-GB", {
            weekday: "short",
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            timeZoneName: "short",
          })}
        </p>
      </div>

      {full ? (
        <p className="font-semibold text-vermilion">This showdown is full.</p>
      ) : !viewer ? (
        <UsernameJoin code={showdown.code} signInHref={signInPath(next, "personal")} />
      ) : (
        <JoinButton code={showdown.code} rejoin={joined} />
      )}
      <InviteButton text={`Join my GitHub showdown "${showdown.name}" and see where you rank 👀`} />
      {joined && <p className="-mt-6 text-sm text-[#3ddc84]">You&apos;re in. Come back when the clock hits zero.</p>}

      <section className="flex w-full flex-col gap-4">
        <h2 className="font-mono text-sm text-paper/60">
          {players.length} of {showdown.maxPlayers} in the arena
        </h2>
        {sorted.length === 0 ? (
          <p className="rounded-3xl border-2 border-dashed border-white/15 px-6 py-10 text-paper/60">
            Nobody yet. Be the first, then share the link.
          </p>
        ) : (
          <ul className="flex flex-wrap justify-center gap-3">
            {sorted.map((p, i) => (
              <li
                key={p.login}
                className="showdown-pop flex items-center gap-2 rounded-full bg-white/[0.06] py-1.5 pr-4 pl-1.5 ring-1 ring-white/10"
                style={{ animationDelay: `${Math.min(i, 20) * 40}ms` }}
              >
                <img
                  src={`${p.avatarUrl}${p.avatarUrl.includes("?") ? "&" : "?"}s=64`}
                  alt=""
                  width={32}
                  height={32}
                  className="rounded-full bg-white/10"
                />
                <span className="font-semibold">@{p.login}</span>
                {isVerified(p) && <VerifiedMark />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="max-w-xl text-sm text-paper/50">{MODE_RULES[showdown.mode]}</p>
    </div>
  );
}

/** Joined by signing in with that GitHub account. */
export function VerifiedMark() {
  return (
    <span title="Signed in with GitHub" className="text-[#3ddc84]">
      ✓<span className="sr-only"> signed in with GitHub</span>
    </span>
  );
}
