"use client";

import { useState } from "react";

/** A featured share card that degrades to a designed placeholder, never a broken image. */
export function FeaturedCardImage({ src, login, avatar, bg, fg }: { src: string; login: string; avatar: string; bg: string; fg: string }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <div className="relative h-full w-full">
      {state !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={`@${login}'s share card`}
          loading="lazy"
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
          className={`h-full w-full object-cover transition-opacity duration-500 ${state === "ready" ? "opacity-100" : "opacity-0"}`}
        />
      )}
      {state === "loading" && <div className="card-shimmer absolute inset-0" aria-hidden="true" />}
      {state === "failed" && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center"
          style={{ background: bg, color: fg }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={avatar} alt="" className="size-28 rounded-full ring-4 ring-current/30" />
          <div className="display text-3xl">@{login}</div>
          <div className="font-mono text-sm opacity-80">tap to unwrap →</div>
        </div>
      )}
    </div>
  );
}
