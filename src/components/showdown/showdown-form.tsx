"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

const DURATIONS = [
  { id: "30m", label: "30 minutes" },
  { id: "1h", label: "1 hour" },
  { id: "2h", label: "2 hours" },
  { id: "3h", label: "3 hours" },
  { id: "24h", label: "24 hours" },
  { id: "7d", label: "7 days" },
  { id: "custom", label: "Pick a time" },
] as const;

/** Starting a showdown: a name, what counts, and when the results come out. */
export function ShowdownForm({
  initialName = "",
  initialMode = "year",
  initialVisibility = "public",
}: {
  initialName?: string;
  initialMode?: "year" | "sprint";
  initialVisibility?: "public" | "private";
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [mode, setMode] = useState<"year" | "sprint">(initialMode);
  const [visibility, setVisibility] = useState<"public" | "private">(initialVisibility);
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]["id"]>("3h");
  const [endsAt, setEndsAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startBusy(async () => {
      const response = await fetch("/api/showdown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          mode,
          visibility,
          duration,
          endsAt: duration === "custom" && endsAt ? new Date(endsAt).toISOString() : undefined,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { code?: string; error?: string };
      if (!response.ok || !body.code) return setError(body.error ?? "Couldn't start it. Try again.");
      router.push(`/s/${body.code}`);
    });
  };

  const choice = (active: boolean) =>
    `rounded-2xl p-4 text-left ring-2 transition ${active ? "bg-paper text-ink ring-sun" : "bg-white/[0.04] text-paper ring-white/10 hover:ring-white/30"}`;

  return (
    <form onSubmit={submit} className="flex flex-col gap-7">
      <label className="flex flex-col gap-2">
        <span className="font-mono text-sm text-paper/70">Name it</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="Harare Flutter Devs: December Sprint"
          className="h-14 rounded-2xl border-2 border-white/20 bg-transparent px-5 text-lg text-paper outline-none placeholder:text-paper/35 focus:border-sun"
        />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-mono text-sm text-paper/70">What counts</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => setMode("year")} className={choice(mode === "year")} aria-pressed={mode === "year"}>
            <span className="display block text-2xl">Year so far</span>
            <span className="mt-1 block text-sm opacity-75">Ranks everyone&apos;s 2026: contributions, then streak, then active days.</span>
          </button>
          <button type="button" onClick={() => setMode("sprint")} className={choice(mode === "sprint")} aria-pressed={mode === "sprint"}>
            <span className="display block text-2xl">Sprint ⚡</span>
            <span className="mt-1 block text-sm opacity-75">
              Only what people ship from now until the reveal. Public pushes, PRs and reviews.
            </span>
          </button>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-mono text-sm text-paper/70">Who can join</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setVisibility("public")}
            className={choice(visibility === "public")}
            aria-pressed={visibility === "public"}
          >
            <span className="display block text-2xl">Public 🌍</span>
            <span className="mt-1 block text-sm opacity-75">Anyone with the link can jump in.</span>
          </button>
          <button
            type="button"
            onClick={() => setVisibility("private")}
            className={choice(visibility === "private")}
            aria-pressed={visibility === "private"}
          >
            <span className="display block text-2xl">Private 🔒</span>
            <span className="mt-1 block text-sm opacity-75">Only you add players. Everyone can still watch it live.</span>
          </button>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-mono text-sm text-paper/70">Results come out in</legend>
        <div className="flex flex-wrap gap-2">
          {DURATIONS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDuration(d.id)}
              aria-pressed={duration === d.id}
              className={`h-11 rounded-full px-5 font-semibold transition ${duration === d.id ? "bg-sun text-ink" : "bg-white/10 text-paper hover:bg-white/15"}`}
            >
              {d.label}
            </button>
          ))}
        </div>
        {duration === "custom" && (
          <input
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            className="mt-2 h-12 rounded-2xl border-2 border-white/20 bg-transparent px-4 text-paper [color-scheme:dark] outline-none focus:border-sun"
          />
        )}
      </fieldset>

      <button
        type="submit"
        disabled={busy}
        className="h-14 rounded-full bg-vermilion text-lg font-bold text-white transition hover:brightness-110 disabled:opacity-70"
      >
        {busy ? "Setting up the arena…" : "Start the showdown →"}
      </button>
      {error && (
        <p role="alert" className="font-semibold text-vermilion">
          {error}
        </p>
      )}
    </form>
  );
}
