"use client";

import { useEffect, useState } from "react";

const STEP_MS = 1700;
const COLS = 13;
const ROWS = 5;

/**
 * Shown while GitHub is being read: a contribution grid lighting up in a wave,
 * the step being worked on, and a bar that keeps moving. The steps are a
 * script, not real progress (GitHub doesn't report any), so they never claim
 * to be done: the last one stays until the page arrives.
 */
export function Loader({ title, steps, tone = "light" }: { title: string; steps: string[]; tone?: "light" | "dark" }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(s + 1, steps.length - 1)), STEP_MS);
    return () => clearInterval(id);
  }, [steps.length]);

  const dark = tone === "dark";
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-7 text-center" role="status" aria-live="polite">
      <div className="grid gap-[5px]" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }} aria-hidden="true">
        {Array.from({ length: COLS * ROWS }, (_, i) => {
          const col = i % COLS;
          const row = Math.floor(i / COLS);
          return (
            <span
              key={i}
              className="loader-cell size-4 rounded-[4px] sm:size-5"
              style={{
                animationDelay: `${(col + row) * 90}ms`,
                ["--cell" as string]: ["#ff4a1c", "#ffd84a", "#1f3cff", "#ff5c8a"][(col * 7 + row * 3) % 4],
                ["--idle" as string]: dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)",
              }}
            />
          );
        })}
      </div>
      <div>
        <p className="display text-3xl sm:text-4xl">{title}</p>
        <p key={step} className="loader-step mt-2 min-h-6 text-base opacity-75">
          {steps[step]}
        </p>
      </div>
      <div className={`h-1.5 w-56 overflow-hidden rounded-full ${dark ? "bg-white/10" : "bg-black/10"}`} aria-hidden="true">
        <div className="loader-bar h-full w-1/3 rounded-full bg-vermilion" />
      </div>
    </div>
  );
}

export const WRAP_STEPS = [
  "Reading your commits…",
  "Finding your power hour…",
  "Counting the late nights…",
  "Tallying pull requests and reviews…",
  "Checking which branches made it to production…",
  "Picking your nickname…",
  "Tuning the soundtrack…",
];

export const TEAM_STEPS = [
  "Listing the organization's members…",
  "Counting everyone's commits…",
  "Adding up pull requests and reviews…",
  "Ranking the leaderboard…",
  "Handing out awards…",
];

export const PROJECT_STEPS = [
  "Finding where each repository's work lands…",
  "Reading a year of commits across the repositories…",
  "Collecting merged and open pull requests…",
  "Crediting reviewers…",
  "Ranking the project leaderboard…",
];
