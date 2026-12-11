"use client";

import { useState } from "react";

/** A terminal-style code block with a copy button. */
export function CopyBlock({ lines, label }: { lines: string[]; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lines.filter((l) => !l.startsWith("#")).join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked; the text is still selectable */
    }
  };
  return (
    <div className="overflow-hidden rounded-2xl bg-[#0f0e0d] text-[#f3eee6] shadow-xl ring-1 ring-white/10">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="size-3 rounded-full bg-vermilion" />
          <span className="size-3 rounded-full bg-sun" />
          <span className="size-3 rounded-full bg-[#3ccf6e]" />
          <span className="ml-2 text-xs text-white/50">{label}</span>
        </div>
        <button onClick={copy} className="h-8 rounded-full px-3 text-xs font-semibold text-white/70 hover:bg-white/10 hover:text-white">
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-5 font-mono text-[13.5px] leading-7">
        {lines.map((line, i) =>
          line.startsWith("#") ? (
            <div key={i} className="text-white/40">
              {line}
            </div>
          ) : (
            <div key={i}>
              <span className="text-vermilion select-none">$ </span>
              {line}
            </div>
          ),
        )}
      </pre>
    </div>
  );
}
