"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

/** Time left until the reveal; refreshes the page when it reaches zero. */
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

  if (now === null) return <span className="tabular">--:--:--</span>;
  const left = Math.max(0, endsAt - now);
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="tabular" role="timer" aria-label="Time until the reveal">
      {d > 0 ? `${d}d ` : ""}
      {pad(h)}:{pad(m)}:{pad(s)}
    </span>
  );
}

/** Joins the showdown with the signed-in account, then shows the updated lobby. */
export function JoinButton({ code, rejoin = false }: { code: string; rejoin?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const join = () =>
    startBusy(async () => {
      setError(null);
      const response = await fetch(`/api/showdown/${code}/join`, { method: "POST" });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) return setError(body.error ?? "Couldn't join. Try again.");
      router.refresh();
    });
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        onClick={join}
        disabled={busy}
        className={`h-14 rounded-full px-8 text-lg font-bold transition disabled:opacity-70 ${
          rejoin ? "bg-white/10 text-paper ring-1 ring-white/20" : "bg-vermilion text-white hover:brightness-110"
        }`}
      >
        {busy ? "Reading your year…" : rejoin ? "Refresh my stats" : "Join the showdown →"}
      </button>
      {error && (
        <p role="alert" className="text-sm font-semibold text-vermilion">
          {error}
        </p>
      )}
    </div>
  );
}

/** While the leaderboard is being worked out by someone else's visit: check again shortly. */
export function RefreshSoon({ seconds = 4 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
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
    <div className="flex flex-col items-center gap-2">
      <button onClick={share} className="h-12 rounded-full bg-paper px-6 font-bold text-ink transition hover:-translate-y-0.5">
        {state === "copied" ? "Copied: paste it in your group chat ✓" : label}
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

/**
 * Signed out: join by typing a GitHub username, with signing in offered as the better way.
 * Signing in gets a ✓ and locks the spot; turning on private contributions is what lifts the score.
 */
export function UsernameJoin({ code, signInHref }: { code: string; signInHref: string }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [joined, setJoined] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const join = (e: React.FormEvent) => {
    e.preventDefault();
    startBusy(async () => {
      setError(null);
      const response = await fetch(`/api/showdown/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      const body = (await response.json().catch(() => ({}))) as { login?: string; error?: string };
      if (!response.ok) return setError(body.error ?? "Couldn't join. Try again.");
      setJoined(body.login ?? username);
      setUsername("");
      router.refresh();
    });
  };

  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-4">
      <form onSubmit={join} className="flex w-full flex-col gap-2 sm:flex-row">
        <label className="flex h-14 flex-1 items-center rounded-full border-2 border-white/20 px-5 focus-within:border-sun">
          <span className="font-mono text-paper/50" aria-hidden="true">
            @
          </span>
          <span className="sr-only">Your GitHub username</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="your-github-username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={40}
            className="h-full w-full bg-transparent pl-1 text-lg text-paper outline-none placeholder:text-paper/35"
          />
        </label>
        <button
          type="submit"
          disabled={busy || !username.trim()}
          className="h-14 rounded-full bg-vermilion px-8 text-lg font-bold text-white transition hover:brightness-110 disabled:opacity-60"
        >
          {busy ? "Reading your year…" : "Join →"}
        </button>
      </form>
      {error && (
        <p role="alert" className="text-sm font-semibold text-vermilion">
          {error}
        </p>
      )}
      {joined && !error && <p className="text-sm text-[#3ddc84]">@{joined} is in. Come back when the clock hits zero.</p>}

      <div className="w-full rounded-3xl bg-white/[0.04] p-5 text-left ring-1 ring-white/10">
        <p className="font-bold">Want the best shot at the top? 👀</p>
        <ul className="mt-2 flex flex-col gap-1.5 text-sm text-paper/75">
          <li>
            <a href={signInHref} className="font-semibold text-sun underline underline-offset-4">
              Sign in with GitHub
            </a>{" "}
            for a <span className="text-[#3ddc84]">✓</span> next to your name. Your spot is locked, so nobody else can add or change it.
          </li>
          <li>
            Turn on{" "}
            <a
              href="https://github.com/settings/profile"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-sun underline underline-offset-4"
            >
              Include private contributions
            </a>{" "}
            on GitHub, so work in private repos counts toward your score. Then join (or join again) here.
          </li>
        </ul>
      </div>
    </div>
  );
}
