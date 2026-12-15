"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { isValidLogin } from "@/lib/github/validate";

const clean = (v: string) =>
  v
    .trim()
    .replace(/^@/, "")
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\/.*$/, "");

/** Two usernames in, a head-to-head out. */
export function VersusForm({ initial = ["", ""], tone = "light" }: { initial?: [string, string]; tone?: "light" | "dark" }) {
  const router = useRouter();
  const [a, setA] = useState(initial[0]);
  const [b, setB] = useState(initial[1]);
  const [error, setError] = useState<string | null>(null);
  // A transition, not a flag: it ends when the new match-up has rendered. A flag stayed on when the
  // form lives on the match-up page itself, which stays mounted while the next one loads.
  const [going, startGoing] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const [x, y] = [clean(a), clean(b)];
    if (!isValidLogin(x) || !isValidLogin(y)) return setError("Both need to be GitHub usernames.");
    if (x.toLowerCase() === y.toLowerCase()) return setError("Pick someone else: you'd tie with yourself.");
    setError(null);
    startGoing(() => router.push(`/vs/${encodeURIComponent(x)}/${encodeURIComponent(y)}`));
  };

  const dark = tone === "dark";
  const field = `h-12 w-full min-w-0 rounded-full border-2 bg-transparent pl-9 pr-4 font-mono text-base outline-none transition focus-visible:outline-none ${
    dark
      ? "border-white/25 text-paper placeholder:text-paper/40 focus:border-sun"
      : "border-[var(--fg)] placeholder:text-[var(--muted)] focus:border-vermilion"
  }`;
  const at = `pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-mono ${dark ? "text-paper/50" : "text-[var(--muted)]"}`;

  return (
    <form onSubmit={submit} aria-label="Head to head" className="w-full">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Your GitHub username</span>
          <span className={at} aria-hidden="true">
            @
          </span>
          <input
            value={a}
            onChange={(e) => setA(e.target.value)}
            placeholder="you"
            autoCapitalize="none"
            spellCheck={false}
            className={field}
          />
        </label>
        <span className={`text-center font-mono text-sm font-bold ${dark ? "text-paper/60" : "text-[var(--muted)]"}`} aria-hidden="true">
          vs
        </span>
        <label className="relative flex-1">
          <span className="sr-only">A friend&apos;s GitHub username</span>
          <span className={at} aria-hidden="true">
            @
          </span>
          <input
            value={b}
            onChange={(e) => setB(e.target.value)}
            placeholder="a-friend"
            autoCapitalize="none"
            spellCheck={false}
            className={field}
          />
        </label>
        <button
          type="submit"
          disabled={going}
          className="h-12 shrink-0 rounded-full bg-vermilion px-6 font-semibold text-white transition hover:brightness-110 disabled:opacity-70"
        >
          {going ? "Lining up…" : "Compare →"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-vermilion">
          {error}
        </p>
      )}
    </form>
  );
}
