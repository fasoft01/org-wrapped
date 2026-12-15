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

/** Copies an invite (or result) with the link, or opens the phone's share sheet. */
export function InviteButton({ text, label = "Invite devs" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = window.location.href.split("?")[0];
    try {
      if (navigator.share) return void (await navigator.share({ text, url }));
      await navigator.clipboard.writeText(`${text} ${url}`);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      /* closed the share sheet */
    }
  };
  return (
    <button onClick={share} className="h-12 rounded-full bg-paper px-6 font-bold text-ink transition hover:-translate-y-0.5">
      {done ? "Link copied" : label}
    </button>
  );
}
