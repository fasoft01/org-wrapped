"use client";

import { useState } from "react";

/** Copies the current page's address. */
export function CopyLink({ label }: { label: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      setDone(false);
    }
  };
  return (
    <button onClick={copy} className="h-12 rounded-full bg-paper px-6 font-semibold text-ink transition hover:-translate-y-0.5">
      {done ? "Link copied" : label}
    </button>
  );
}
