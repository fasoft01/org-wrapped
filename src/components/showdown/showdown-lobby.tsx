import { signInPath } from "@/lib/auth/return-to";
import { isCreator, isPrivate, isVerified, type Results, type Showdown } from "@/lib/showdown/logic";
import { LiveBoard } from "./showdown-board";
import {
  AddPlayers,
  ClaimSpot,
  Countdown,
  ExtendTime,
  InviteButton,
  JoinCard,
  LiveRefresh,
  LocalTime,
  PrivateNote,
  RefreshMine,
} from "./showdown-live";

const MODE_LABEL = { year: "Year so far", sprint: "Sprint ⚡" } as const;
const MODE_RULES = {
  year: "Ranked on contributions, then longest streak, then active days. Private work counts when “Include private contributions” is on in your GitHub profile.",
  sprint:
    "Only what you ship before the reveal counts: 1 point a commit pushed, 3 a pull request opened, 2 a review. Public repos only. Scores update every few minutes.",
} as const;

/** While the clock runs: the countdown, the way in, and the standings updating live. */
export function ShowdownLobby({
  showdown,
  live,
  viewer,
}: {
  showdown: Showdown;
  live: Results;
  viewer: { login: string; avatarUrl: string } | null;
}) {
  const ranking = live.ranking;
  const me = viewer ? ranking.find((p) => p.login.toLowerCase() === viewer.login.toLowerCase()) : undefined;
  const full = !me && ranking.length >= showdown.maxPlayers;
  const signInHref = signInPath(`/s/${showdown.code}`, "personal", false, "github");
  const creator = isCreator(showdown, viewer?.login);
  const closed = isPrivate(showdown) && !creator;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-7 px-4 py-10 sm:px-5 sm:py-14">
      <LiveRefresh seconds={showdown.mode === "sprint" ? 30 : 20} />
      <header className="flex flex-col items-center gap-4 text-center">
        <p className="flex flex-wrap items-center justify-center gap-2 font-mono text-xs text-paper/70">
          <span className="rounded-full bg-sun px-3 py-1 font-bold text-ink">{showdown.code}</span>
          <span className="rounded-full bg-white/[0.06] px-3 py-1 ring-1 ring-white/10">{MODE_LABEL[showdown.mode]}</span>
          {isPrivate(showdown) && <span className="rounded-full bg-white/[0.06] px-3 py-1 ring-1 ring-white/10">🔒 Private</span>}
          <span className="rounded-full bg-white/[0.06] px-3 py-1 ring-1 ring-white/10">by @{showdown.createdBy}</span>
        </p>
        <h1 className="display text-[clamp(40px,9vw,72px)] leading-[0.95] text-balance">{showdown.name}</h1>
      </header>

      <section
        aria-label="Countdown"
        className="flex flex-col items-center gap-3 rounded-[28px] bg-white/[0.04] px-3 py-6 ring-1 ring-white/10 sm:py-7"
      >
        <p className="font-mono text-[11px] tracking-[0.25em] text-paper/60 uppercase">Final results in</p>
        <Countdown endsAt={showdown.endsAt} />
        <p className="text-sm text-paper/55">
          <LocalTime at={showdown.endsAt} />
        </p>
        {creator && <ExtendTime code={showdown.code} endsAt={showdown.endsAt} />}
      </section>

      {me && <InviteButton text={inviteText(showdown)} label={closed ? "Share to watch" : "Invite devs"} />}

      {me && !isVerified(me) && <ClaimSpot code={showdown.code} login={me.login} />}

      {creator ? (
        <AddPlayers code={showdown.code} joined={Boolean(me)} />
      ) : me ? null : closed ? (
        <PrivateNote creator={showdown.createdBy} />
      ) : full ? (
        <p className="rounded-[28px] bg-white/[0.04] p-6 text-center font-semibold text-vermilion ring-1 ring-white/10">
          This showdown is full ({showdown.maxPlayers} players). Start your own instead.
        </p>
      ) : (
        <JoinCard code={showdown.code} viewer={viewer} signInHref={signInHref} />
      )}

      <LiveBoard
        code={showdown.code}
        ranking={ranking}
        viewer={me ? me.login : null}
        mode={showdown.mode}
        footer={
          <span className="flex flex-wrap items-center gap-3">
            {me && showdown.mode === "year" && <RefreshMine code={showdown.code} />}
            <span>
              {ranking.length}/{showdown.maxPlayers} devs
            </span>
          </span>
        }
      />

      {!me && (
        <div className="flex flex-col items-center gap-2 text-center">
          <InviteButton text={inviteText(showdown)} label={closed ? "Share to watch" : "Invite devs"} />
          <p className="text-xs text-paper/50">The more devs, the better the reveal.</p>
        </div>
      )}

      <p className="text-center text-xs leading-relaxed text-paper/45">{MODE_RULES[showdown.mode]}</p>
    </div>
  );
}

/** Joined by signing in with that GitHub account. */
export function VerifiedMark() {
  return (
    <span title="Signed in with GitHub" className="shrink-0 text-[#3ddc84]">
      ✓<span className="sr-only"> signed in with GitHub</span>
    </span>
  );
}

function inviteText(showdown: Showdown) {
  return isPrivate(showdown)
    ? `Watch "${showdown.name}" live: who's top of the GitHub leaderboard? 👀`
    : `Join my GitHub showdown "${showdown.name}" and see where you rank 👀`;
}
