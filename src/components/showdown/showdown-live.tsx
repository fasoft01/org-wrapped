"use client";
/* eslint-disable @next/next/no-img-element -- GitHub avatars, already sized by GitHub. */

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { rememberMe } from "./showdown-board";

const avatar = (url: string, size: number) => `${url}${url.includes("?") ? "&" : "?"}s=${size * 2}`;
const subscribeNever = () => () => {};

/** Time left until the reveal, as big segmented digits; refreshes the page when it reaches zero. */
export function Countdown({ endsAt }: { endsAt: number }) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt) router.refresh();
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [endsAt, router]);

  const left = now === null ? null : Math.max(0, endsAt - now);
  const parts =
    left === null
      ? null
      : {
          days: Math.floor(left / 86_400_000),
          hrs: Math.floor((left % 86_400_000) / 3_600_000),
          min: Math.floor((left % 3_600_000) / 60_000),
          sec: Math.floor((left % 60_000) / 1000),
        };
  const units = parts && parts.days > 0 ? (["days", "hrs", "min", "sec"] as const) : (["hrs", "min", "sec"] as const);
  const label = parts
    ? `${parts.days ? `${parts.days} days ` : ""}${parts.hrs} hours ${parts.min} minutes ${parts.sec} seconds until the reveal`
    : "Time until the reveal";

  return (
    <div role="timer" aria-label={label} className="flex items-start gap-1.5 sm:gap-3">
      {units.map((unit, i) => (
        <div key={unit} className="flex items-start gap-1.5 sm:gap-3">
          {i > 0 && (
            <span className="display pt-3 text-3xl text-paper/25 sm:text-5xl" aria-hidden="true">
              :
            </span>
          )}
          <div className="flex flex-col items-center gap-1.5" aria-hidden="true">
            <span
              className={`display tabular grid min-w-[2.1ch] place-items-center rounded-2xl bg-ink px-2 py-1.5 leading-none text-sun ring-1 ring-white/10 ${
                units.length === 4 ? "text-[clamp(38px,11vw,72px)]" : "text-[clamp(46px,14vw,80px)]"
              }`}
            >
              {parts ? String(parts[unit]).padStart(2, "0") : "--"}
            </span>
            <span className="font-mono text-[10px] tracking-[0.2em] text-paper/50 uppercase">{unit}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** A moment in the visitor's own time zone (the server runs in UTC, so this renders in the browser). */
export function LocalTime({ at, prefix = "Results at" }: { at: number; prefix?: string }) {
  const text = useSyncExternalStore(
    subscribeNever,
    () =>
      new Date(at).toLocaleString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short",
      }),
    () => "",
  );
  return <span>{text ? `${prefix} ${text}` : " "}</span>;
}

/** Keeps the live board fresh: re-reads the page every few seconds while it's open and visible. */
export function LiveRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    const onShow = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [router, seconds]);
  return null;
}

/** While the final leaderboard is being worked out by someone else's visit: check again shortly. */
export function RefreshSoon({ seconds = 4 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}

const JOIN_STEPS = [
  "Finding you on GitHub…",
  "Counting contributions…",
  "Measuring the streak…",
  "Picking a nickname…",
  "Saving the spot…",
];

/** What's happening while a join is read from GitHub (it can take a little while). */
function JoinSteps() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, JOIN_STEPS.length - 1)), 2200);
    return () => clearInterval(timer);
  }, []);
  return (
    <div role="status" className="flex flex-col items-center gap-4 py-6 text-center">
      <div className="flex gap-1.5" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="card-printing-dot size-2.5 rounded-full bg-sun" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
      <p key={step} className="showdown-rise text-lg font-semibold">
        {JOIN_STEPS[step]}
      </p>
      <div className="h-1 w-48 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        <div
          className="h-full rounded-full bg-sun transition-all duration-700"
          style={{ width: `${((step + 1) / JOIN_STEPS.length) * 92}%` }}
        />
      </div>
    </div>
  );
}

type Joined = { login: string; avatarUrl: string };

async function postJoin(code: string, username?: string): Promise<{ ok: true; player: Joined } | { ok: false; error: string }> {
  const response = await fetch(`/api/showdown/${code}/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(username ? { username } : {}),
  }).catch(() => null);
  if (!response) return { ok: false, error: "No connection. Check your internet and try again." };
  const body = (await response.json().catch(() => ({}))) as Partial<Joined> & { error?: string };
  if (!response.ok || !body.login) return { ok: false, error: body.error ?? "Couldn't join. Try again." };
  return { ok: true, player: { login: body.login, avatarUrl: body.avatarUrl ?? `https://github.com/${body.login}.png` } };
}

const GITHUB_MARK = (
  <svg viewBox="0 0 16 16" className="size-5" fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

/** "Refresh my stats", for someone already on the board (re-reads their year). */
export function RefreshMine({ code, label = "Refresh my stats" }: { code: string; label?: string }) {
  const router = useRouter();
  const [busy, startBusy] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <button
        onClick={() =>
          startBusy(async () => {
            setError(null);
            const result = await postJoin(code);
            if (!result.ok) return setError(result.error);
            router.refresh();
          })
        }
        disabled={busy}
        className="font-semibold text-paper/70 underline underline-offset-4 hover:text-paper disabled:no-underline disabled:opacity-60"
      >
        {busy ? "Refreshing…" : label}
      </button>
      {error && <span className="text-vermilion">{error}</span>}
    </span>
  );
}

/**
 * The way in, as one card that changes with the visitor's state:
 *  - signed out: type a username (or sign in for a ✓),
 *  - signed in, not in yet: one button,
 *  - joining: what's being read, step by step,
 *  - just added by username: who's in, and the next thing to do.
 */
export function JoinCard({ code, viewer, signInHref }: { code: string; viewer: Joined | null; signInHref: string }) {
  const router = useRouter();
  const [added, setAdded] = useState<Joined | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();

  const join = (typed?: string) =>
    startBusy(async () => {
      setError(null);
      const result = await postJoin(code, typed);
      if (!result.ok) return setError(result.error);
      if (typed) {
        rememberMe(code, result.player.login);
        setAdded(result.player);
      }
      router.refresh();
    });

  const card = "rounded-[28px] bg-white/[0.04] p-5 ring-1 ring-white/10 sm:p-7";

  if (busy) {
    return (
      <section aria-label="Joining" className={card}>
        <JoinSteps />
      </section>
    );
  }

  if (added) {
    return (
      <section aria-label="Joined" className={`${card} showdown-pop flex items-center gap-4`}>
        <div className="relative shrink-0">
          <img
            src={avatar(added.avatarUrl, 56)}
            alt=""
            width={56}
            height={56}
            className="size-14 rounded-full bg-white/10 ring-4 ring-sun"
          />
          <span className="absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full bg-[#3ddc84] text-sm font-bold text-ink ring-2 ring-ink">
            ✓
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="display truncate text-2xl">@{added.login} is in 🎉</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <a href={signInHref} className="font-semibold text-sun underline underline-offset-4">
              Is this you? Sign in for a ✓
            </a>
            <button
              onClick={() => {
                setAdded(null);
                setError(null);
              }}
              className="font-semibold text-paper/60 underline underline-offset-4 hover:text-paper"
            >
              Add someone else
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (viewer) {
    return (
      <section aria-label="Join" className={`${card} flex flex-col items-center gap-4 text-center`}>
        <div className="flex items-center gap-3">
          <img src={avatar(viewer.avatarUrl, 48)} alt="" width={48} height={48} className="size-12 rounded-full bg-white/10" />
          <p className="text-left text-paper/70">
            Signed in as
            <span className="block font-semibold text-paper">@{viewer.login}</span>
          </p>
        </div>
        <button
          onClick={() => join()}
          className="h-14 w-full max-w-sm rounded-full bg-vermilion text-lg font-bold text-white transition hover:brightness-110 active:scale-[0.98]"
        >
          Join the showdown →
        </button>
        {error && (
          <p role="alert" className="text-sm font-semibold text-vermilion">
            {error}
          </p>
        )}
      </section>
    );
  }

  return (
    <section aria-label="Join" className={`${card} flex flex-col gap-5`}>
      <div className="flex flex-col gap-1 text-center">
        <h2 className="display text-3xl">Jump in</h2>
        <p className="text-sm text-paper/65">Just your GitHub username. No sign-up.</p>
      </div>
      <UsernameForm onSubmit={(name) => join(name)} />
      {error && (
        <p role="alert" className="-mt-2 text-center text-sm font-semibold text-vermilion">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3 text-xs text-paper/40" aria-hidden="true">
        <span className="h-px flex-1 bg-white/10" />
        or
        <span className="h-px flex-1 bg-white/10" />
      </div>

      <a
        href={signInHref}
        className="flex h-12 items-center justify-center gap-2 rounded-full bg-paper font-bold text-ink transition hover:brightness-95 active:scale-[0.98]"
      >
        {GITHUB_MARK}
        Sign in with GitHub for a <span className="text-[#18a957]">✓</span>
      </a>

      <ul className="flex flex-col gap-2.5 rounded-2xl bg-ink/60 p-4 text-sm text-paper/70 ring-1 ring-white/5">
        <li className="flex gap-3">
          <span aria-hidden="true">🔒</span>
          <span>
            <span className="font-semibold text-paper">Signed in, your spot is locked.</span> Nobody else can add or change it.
          </span>
        </li>
        <li className="flex gap-3">
          <span aria-hidden="true">📈</span>
          <span>
            <span className="font-semibold text-paper">Private repos?</span> Turn on{" "}
            <a
              href="https://github.com/settings/profile"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-sun underline underline-offset-4"
            >
              Include private contributions
            </a>{" "}
            so that work counts too. It&apos;s the easiest way up the board.
          </span>
        </li>
      </ul>
    </section>
  );
}

/** "@ your-username [Join →]": the one input for typing a GitHub username. */
function UsernameForm({
  onSubmit,
  action = "Join →",
  placeholder = "your-username",
}: {
  onSubmit: (name: string) => void;
  action?: string;
  placeholder?: string;
}) {
  const [username, setUsername] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!username.trim()) return;
        onSubmit(username.trim());
        setUsername("");
      }}
      className="flex flex-col gap-2 sm:flex-row"
    >
      <label className="flex h-14 flex-1 items-center rounded-full bg-ink px-5 ring-2 ring-white/15 transition focus-within:ring-sun">
        <span className="font-mono text-lg text-paper/40" aria-hidden="true">
          @
        </span>
        <span className="sr-only">Your GitHub username</span>
        <input
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
          }}
          placeholder={placeholder}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          spellCheck={false}
          maxLength={40}
          enterKeyHint="go"
          className="h-full w-full min-w-0 bg-transparent pl-1 text-lg text-paper outline-none placeholder:text-paper/30"
        />
      </label>
      <button
        type="submit"
        disabled={!username.trim()}
        className="h-14 shrink-0 rounded-full bg-vermilion px-8 text-lg font-bold text-white transition hover:brightness-110 active:scale-[0.98] disabled:bg-white/10 disabled:text-paper/40"
      >
        {action}
      </button>
    </form>
  );
}

/** The creator's tool for a private showdown (or any of theirs): add players by username. */
export function AddPlayers({ code, joined }: { code: string; joined: boolean }) {
  const router = useRouter();
  const [added, setAdded] = useState<Joined[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const run = (username?: string) =>
    startBusy(async () => {
      setError(null);
      const result = await postJoin(code, username);
      if (!result.ok) return setError(result.error);
      if (username) setAdded((list) => [result.player, ...list.filter((p) => p.login !== result.player.login)]);
      router.refresh();
    });
  return (
    <section aria-label="Add players" className="flex flex-col gap-4 rounded-[28px] bg-white/[0.04] p-5 ring-1 ring-white/10 sm:p-7">
      <div className="flex flex-col gap-1 text-center">
        <h2 className="display text-3xl">Add players</h2>
        <p className="text-sm text-paper/65">You started this one. Type your devs&apos; GitHub usernames to put them on the board.</p>
      </div>
      {busy ? <JoinSteps /> : <UsernameForm onSubmit={(name) => run(name)} action="Add →" placeholder="their-username" />}
      {error && (
        <p role="alert" className="-mt-1 text-center text-sm font-semibold text-vermilion">
          {error}
        </p>
      )}
      {added.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-2">
          {added.map((p) => (
            <li
              key={p.login}
              className="showdown-pop flex items-center gap-2 rounded-full bg-[#3ddc84]/10 py-1 pr-3 pl-1 text-sm ring-1 ring-[#3ddc84]/30"
            >
              <img src={avatar(p.avatarUrl, 24)} alt="" width={24} height={24} className="size-6 rounded-full" />@{p.login} ✓
            </li>
          ))}
        </ul>
      )}
      {!joined && !busy && (
        <button onClick={() => run()} className="text-sm font-semibold text-sun underline underline-offset-4">
          Put yourself on the board too
        </button>
      )}
    </section>
  );
}

/** A private showdown, seen by someone who isn't its creator. */
export function PrivateNote({ creator }: { creator: string }) {
  return (
    <section className="flex items-center gap-4 rounded-[28px] bg-white/[0.04] p-5 ring-1 ring-white/10">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/[0.07] text-2xl" aria-hidden="true">
        🔒
      </span>
      <div className="flex flex-col gap-0.5">
        <p className="font-bold">Private showdown</p>
        <p className="text-sm text-paper/65">Only @{creator} adds players here. Watch it live, or start your own and bring your crew.</p>
      </div>
    </section>
  );
}

/**
 * Shares an invite (or the result) with the link. Phones get the share sheet (WhatsApp and so on);
 * computers copy it, because the desktop share panel often opens nothing. If both fail, the link
 * is shown to copy by hand.
 */
export function InviteButton({ text, label = "Invite devs" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const [link, setLink] = useState("");
  const share = async () => {
    const url = window.location.href.split(/[?#]/)[0];
    setLink(url);
    const phone = window.matchMedia("(pointer: coarse)").matches;
    if (phone && navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return; // closed the sheet
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setState("copied");
      setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("manual");
    }
  };
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <button
        onClick={share}
        className={`flex h-12 items-center gap-2 rounded-full px-6 font-bold transition active:scale-[0.98] ${
          state === "copied" ? "bg-[#3ddc84] text-ink" : "bg-white/10 text-paper ring-1 ring-white/20 hover:bg-white/15"
        }`}
      >
        {state === "copied" ? (
          "Link copied: paste it in your group chat ✓"
        ) : (
          <>
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7M16 6l-4-4-4 4M12 2v13" />
            </svg>
            {label}
          </>
        )}
      </button>
      {state === "manual" && (
        <input
          readOnly
          value={link}
          aria-label="Showdown link"
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
          className="h-10 w-full max-w-sm rounded-full bg-white/10 px-4 text-center font-mono text-sm text-paper outline-none"
        />
      )}
    </div>
  );
}

/** "2h 14m left" for a list, ticking once a minute. */
export function TimeLeft({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, []);
  if (now === null) return <span>&nbsp;</span>;
  const left = endsAt - now;
  if (left <= 0) return <span>Results are in</span>;
  const minutes = Math.ceil(left / 60_000);
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  return <span>{d > 0 ? `${d}d ${h}h left` : h > 0 ? `${h}h ${m}m left` : `${m} min left`}</span>;
}
