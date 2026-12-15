"use client";

import { useState } from "react";
import { providerName, signInHint, type Provider } from "@/lib/provider";

const DAYS = [30, 7, 90] as const;

interface Created {
  url: string;
  to: { login: string; name: string | null; email: string | null };
  expiresAt: number;
}

const formatDate = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });

/**
 * For org owners: a link that lets one named member see the dashboard with names. It only works
 * for that person, after they sign in (with GitHub or GitLab, as the owner did), until it expires.
 * Nothing is stored.
 */
export function ShareDashboard({
  org,
  members,
  provider = "github",
}: {
  org: string;
  members: { login: string; name: string | null }[];
  provider?: Provider;
}) {
  const [to, setTo] = useState("");
  const [days, setDays] = useState<(typeof DAYS)[number]>(DAYS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setCreated(null);
    try {
      const response = await fetch("/api/team-pass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ org, to, days }),
      });
      const body = await response.json().catch(() => ({ error: "Something went wrong. Try again." }));
      if (!response.ok) setError(body.error ?? "Something went wrong. Try again.");
      else setCreated(body as Created);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const mailto = (c: Created) => {
    const first = (c.to.name ?? c.to.login).split(/\s+/)[0];
    const body = `Hi ${first},\n\nHere's ${org}'s team dashboard on Org Wrapped, with everyone's stats:\n\n${c.url}\n\nOpen it and ${signInHint(provider, c.to.login)}. The link only works for you, until ${formatDate(c.expiresAt)}.\n`;
    return `mailto:${c.to.email ? encodeURIComponent(c.to.email) : ""}?${new URLSearchParams({ subject: `${org}'s team dashboard`, body })
      .toString()
      .replace(/\+/g, "%20")}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
        <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
          Member&apos;s {providerName(provider)} username
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            list="share-dashboard-members"
            placeholder="e.g. octocat"
            autoComplete="off"
            spellCheck={false}
            required
            className="h-12 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 text-base"
          />
          <datalist id="share-dashboard-members">
            {members.map((m) => (
              <option key={m.login} value={m.login}>
                {m.name ?? ""}
              </option>
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Works for
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value) as (typeof DAYS)[number])}
            className="h-12 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-base"
          >
            {DAYS.toSorted((a, b) => a - b).map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy} className="h-12 self-end rounded-full bg-vermilion px-6 font-semibold text-white disabled:opacity-60">
          {busy ? "Making link…" : "Make link"}
        </button>
      </form>

      <p role="status" className="min-h-5 text-sm text-vermilion">
        {error}
      </p>

      {created && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
          <p className="text-sm">
            Link for <strong>@{created.to.login}</strong>, working until {formatDate(created.expiresAt)}. Anyone else who opens it sees only
            what they already could.
          </p>
          <input
            readOnly
            value={created.url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Share link"
            className="h-11 w-full truncate rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 font-mono text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className="h-11 rounded-full bg-[var(--fg)] px-5 font-semibold text-[var(--bg)]">
              {copied ? "Link copied" : "Copy link"}
            </button>
            <a href={mailto(created)} className="inline-flex h-11 items-center rounded-full border border-[var(--line)] px-5 font-semibold">
              Email it
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
