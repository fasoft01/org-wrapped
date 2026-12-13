"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface PickerRepo {
  name: string;
  description: string | null;
  language: { name: string; color: string | null } | null;
}

const MAX = 20;

/** Pick any repositories to see them as one project: microservices whose names don't share a stem. */
export function RepoPicker({ org, year, repos }: { org: string; year: number; repos: PickerRepo[] }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? repos.filter((r) => r.name.toLowerCase().includes(q) || r.description?.toLowerCase().includes(q)) : repos;
  }, [repos, query]);

  const toggle = (name: string) =>
    setPicked((p) => (p.includes(name) ? p.filter((n) => n !== name) : p.length >= MAX ? p : [...p, name].toSorted()));

  const href = `/org/${encodeURIComponent(org)}/projects/custom?${new URLSearchParams({ repos: picked.join(","), year: String(year) })}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search repositories</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search repositories"
            className="h-12 w-full rounded-full border border-[var(--line)] bg-[var(--bg)] px-5 text-base outline-none focus:border-[var(--fg)]"
          />
        </label>
        <Link
          href={picked.length ? href : "#"}
          aria-disabled={picked.length === 0}
          onClick={(e) => picked.length === 0 && e.preventDefault()}
          className={`inline-flex h-12 shrink-0 items-center justify-center rounded-full px-6 font-semibold transition ${
            picked.length ? "bg-vermilion text-white hover:-translate-y-0.5" : "pointer-events-none bg-[var(--line)] text-[var(--muted)]"
          }`}
        >
          {picked.length ? `Open project (${picked.length})` : "Pick repositories"}
        </Link>
      </div>

      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Picked repositories">
          {picked.map((name) => (
            <button
              key={name}
              onClick={() => toggle(name)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fg)] px-3 py-1 text-sm font-semibold text-[var(--bg)]"
              aria-label={`Remove ${name}`}
            >
              {name} <span aria-hidden="true">×</span>
            </button>
          ))}
          <button onClick={() => setPicked([])} className="text-sm text-[var(--muted)] underline underline-offset-4">
            Clear
          </button>
        </div>
      )}

      <ul className="grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((r) => {
          const on = picked.includes(r.name);
          return (
            <li key={r.name}>
              <label
                className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
                  on ? "border-vermilion bg-vermilion/10" : "border-[var(--line)] hover:border-[var(--fg)]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(r.name)}
                  className="mt-1 size-4 accent-[var(--color-vermilion)]"
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-semibold">
                    {r.language && (
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.language.color ?? "currentColor" }} />
                    )}
                    <span className="truncate">{r.name}</span>
                  </span>
                  {r.description && <span className="line-clamp-1 text-sm text-[var(--muted)]">{r.description}</span>}
                </span>
              </label>
            </li>
          );
        })}
        {visible.length === 0 && <li className="text-[var(--muted)]">No repositories match.</li>}
      </ul>
      <p className="text-sm text-[var(--muted)]">
        Repositories pushed to in {year}. Pick up to {MAX}; the link you open can be shared with the team.
      </p>
    </div>
  );
}
