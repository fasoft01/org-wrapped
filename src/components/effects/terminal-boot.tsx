"use client";

import { useEffect, useState } from "react";

const CHARS_PER_TICK = 2;
const TICK_MS = 18;
const LINE_PAUSE_TICKS = 9;

/**
 * Types lines out like a terminal session. The first line is the command
 * (prompt shown), the rest are output. Shows everything at once under
 * prefers-reduced-motion.
 */
export function TerminalBoot({ lines, active, className = "" }: { lines: string[]; active: boolean; className?: string }) {
  const total = lines.reduce((s, l) => s + l.length, 0) + lines.length * LINE_PAUSE_TICKS * CHARS_PER_TICK;
  const [typed, setTyped] = useState(0);

  useEffect(() => {
    if (!active) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let n = 0;
    const timer = setInterval(() => {
      n = reduce ? total : n + CHARS_PER_TICK;
      setTyped(n);
      if (n >= total) clearInterval(timer);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [active, total]);

  // Spend the typed budget line by line, with a pause after each line.
  const pause = LINE_PAUSE_TICKS * CHARS_PER_TICK;
  const shown = lines.map((line, i) => {
    const startsAt = lines.slice(0, i).reduce((s, l) => s + l.length + pause, 0);
    return line.slice(0, Math.max(0, typed - startsAt));
  });
  const cursorLine = shown.findIndex((s, i) => s.length < lines[i].length);
  const done = typed >= total;

  return (
    <div className={`font-mono ${className}`} aria-label={lines.join(". ")} role="img">
      {shown.map((text, i) =>
        text || i === 0 || i === cursorLine ? (
          <div key={i} className={i === 0 ? "" : "opacity-75"}>
            {i === 0 && <span className="text-vermilion">$ </span>}
            {text}
            {(i === cursorLine || (done && i === lines.length - 1)) && (
              <span className="ml-[0.1em] inline-block h-[1em] w-[0.55em] translate-y-[0.15em] animate-pulse bg-current" />
            )}
          </div>
        ) : null,
      )}
    </div>
  );
}
