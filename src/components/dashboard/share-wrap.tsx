"use client";

import { useEffect, useRef, useState } from "react";
import { signInHint, type Provider } from "@/lib/provider";

/**
 * Sends someone the link to their own wrap. The link only opens for them (after they sign in with
 * GitHub or GitLab) or for people with team access, so it is safe to forward. Email goes through the sender's
 * own mail app: no mail server, nothing stored.
 */
export function ShareWrap({
  path,
  name,
  email,
  subject,
  intro,
  provider = "github",
}: {
  /** Path of the wrap, e.g. /org/acme/ada?year=2026. */
  path: string;
  name: string;
  /** Their public email, when they have one. */
  email?: string | null;
  subject: string;
  /** First sentence of the message, before the link. */
  intro: string;
  provider?: Provider;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const url = () => `${window.location.origin}${path}`;
  const first = name.split(/\s+/)[0];
  const mailto = () =>
    `mailto:${email ? encodeURIComponent(email) : ""}?${new URLSearchParams({
      subject,
      body: `Hi ${first},\n\n${intro}\n\n${url()}\n\nOpen it and ${signInHint(provider)}. Only you can see it.\n`,
    })
      .toString()
      .replace(/\+/g, "%20")}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Share ${name}'s wrap`}
        title={`Share ${name}'s wrap`}
        className="grid size-11 place-items-center rounded-full text-[var(--muted)] hover:bg-[var(--line)] hover:text-[var(--fg)]"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 w-64 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] text-left shadow-xl"
        >
          <a
            role="menuitem"
            href={mailto()}
            onClick={() => setOpen(false)}
            className="flex min-h-12 flex-col justify-center px-4 py-2 hover:bg-[var(--bg)]"
          >
            <span className="font-semibold">Email the link</span>
            <span className="truncate text-xs text-[var(--muted)]">{email ?? "No public email: you'll type the address"}</span>
          </a>
          <button
            role="menuitem"
            type="button"
            onClick={copy}
            className="flex min-h-12 w-full items-center border-t border-[var(--line)] px-4 text-left font-semibold hover:bg-[var(--bg)]"
          >
            {copied ? "Link copied" : "Copy link"}
          </button>
        </div>
      )}
    </div>
  );
}
