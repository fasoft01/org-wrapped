"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { RepoPicker, type PickerRepo } from "./repo-picker";

export interface ProjectCard {
  slug: string;
  name: string;
  repos: string[];
  href: string;
}

/** Detected projects, and a clearly marked way to build one from any repositories. */
export function ProjectsPanel({ org, year, projects, repos }: { org: string; year: number; projects: ProjectCard[]; repos: PickerRepo[] }) {
  const [building, setBuilding] = useState(projects.length === 0);
  const builder = useRef<HTMLDivElement>(null);

  const startBuilding = () => {
    setBuilding(true);
    // Let the panel render, then bring it into view.
    requestAnimationFrame(() => builder.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <li key={p.slug}>
            <Link
              href={p.href}
              className="flex h-full min-h-32 flex-col gap-2 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 transition hover:-translate-y-0.5 hover:border-[var(--fg)]"
            >
              <span className="text-xs font-semibold text-[var(--muted)]">Found from repository names</span>
              <span className="display text-2xl">{p.name}</span>
              <span className="text-sm text-[var(--muted)]">
                {p.repos.length} repositories: {p.repos.slice(0, 3).join(", ")}
                {p.repos.length > 3 ? ` and ${p.repos.length - 3} more` : ""}
              </span>
            </Link>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={building ? () => setBuilding(false) : startBuilding}
            aria-expanded={building}
            className={`flex h-full min-h-32 w-full flex-col items-start gap-2 rounded-2xl border-2 border-dashed p-4 text-left transition hover:-translate-y-0.5 ${
              building ? "border-vermilion bg-vermilion/10" : "border-vermilion/60 hover:border-vermilion"
            }`}
          >
            <span className="flex items-center gap-2">
              <span
                className="grid size-8 place-items-center rounded-full bg-vermilion text-xl leading-none font-bold text-white"
                aria-hidden="true"
              >
                {building ? "−" : "+"}
              </span>
              <span className="display text-2xl">Build your own project</span>
            </span>
            <span className="text-sm text-[var(--muted)]">
              Microservices with different names? Tick the repositories that make up one product and see them as a single project.
            </span>
          </button>
        </li>
      </ul>

      {building && (
        <div ref={builder} className="mt-5 scroll-mt-24 rounded-2xl border-2 border-vermilion/40 bg-[var(--bg)] p-5">
          <h3 className="display text-2xl">Build your own project</h3>
          <ol className="mt-3 mb-5 grid gap-2 text-sm sm:grid-cols-3">
            {[
              "Search for the repositories that belong together.",
              "Tick each one: an API, a portal, a few services.",
              "Press Open project: you get its dashboard, leaderboard and wraps.",
            ].map((text, i) => (
              <li key={text} className="flex gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--fg)] text-xs font-bold text-[var(--bg)]">
                  {i + 1}
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
          <RepoPicker org={org} year={year} repos={repos} />
        </div>
      )}
    </>
  );
}
