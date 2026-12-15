"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { changeName, type Provider } from "@/lib/provider";
import { ShareWrap } from "./share-wrap";

export interface LeaderboardRow {
  login: string;
  name: string | null;
  avatarUrl: string;
  commits: number;
  mergedPullRequests: number;
  reviewedForOthers: number;
  openPullRequests: number;
  abandonedPullRequests: number;
  activeDays: number;
  longestStreak: number;
  months: number[];
  /** Public email, used to prefill the share email. */
  email?: string | null;
  /** Someone else's row seen without team access: numbers only. */
  anonymous?: boolean;
  /** The signed-in person's own row. */
  isViewer?: boolean;
}

type SortKey = "commits" | "mergedPullRequests" | "reviewedForOthers" | "activeDays" | "longestStreak" | "openPullRequests";

type Column = { key: SortKey; label: string; short: string; flag?: boolean };

/** The columns, named the provider's way: pull requests on GitHub, merge requests on GitLab. */
function columnsFor(provider: Provider): Column[] {
  const changes = capitalize(changeName(provider, true));
  return [
    { key: "commits", label: "Commits", short: "Commits" },
    { key: "mergedPullRequests", label: `${changes} merged`, short: "Merged" },
    { key: "reviewedForOthers", label: `${changes} reviewed for others`, short: "Reviews" },
    { key: "activeDays", label: "Active days", short: "Days" },
    { key: "longestStreak", label: "Longest streak in days", short: "Streak" },
    {
      key: "openPullRequests",
      label: `${changes} still open (unmerged work)`,
      short: provider === "gitlab" ? "Open MRs" : "Open PRs",
      flag: true,
    },
  ];
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Open pull requests at or above this count get flagged. */
const OPEN_PR_FLAG = 3;

export function Leaderboard({
  rows,
  org,
  year,
  canOpen,
  linkQuery,
  title = "Leaderboard",
  shareScope,
  provider = "github",
}: {
  rows: LeaderboardRow[];
  org: string;
  year: number;
  canOpen: boolean;
  /** Extra query for each person's link, e.g. a project, so it opens their wrap for that project. */
  linkQuery?: string;
  title?: string;
  /** What the shared wraps cover, e.g. "dokumazw" or "Deeds at dokumazw"; enables the Share button. */
  shareScope?: string;
  provider?: Provider;
}) {
  const COLUMNS = columnsFor(provider);
  const changes = changeName(provider, true);
  const [sort, setSort] = useState<SortKey>("commits");
  const [query, setQuery] = useState("");

  const ranked = useMemo(() => rows.toSorted((a, b) => b[sort] - a[sort] || a.login.localeCompare(b.login)), [rows, sort]);
  const rankOf = useMemo(() => new Map(ranked.map((r, i) => [r.login, i + 1])), [ranked]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@/, "");
    return q ? ranked.filter((r) => r.login.toLowerCase().includes(q) || r.name?.toLowerCase().includes(q)) : ranked;
  }, [ranked, query]);
  const max = Math.max(1, ...rows.map((r) => r[sort]));
  const column = COLUMNS.find((c) => c.key === sort)!;
  const href = (r: LeaderboardRow) => `/org/${org}/${r.login}?year=${year}${linkQuery ? `&${linkQuery}` : ""}`;
  // Your own row always opens your wrap; other rows only with team access, and never anonymous ones.
  const opens = (r: LeaderboardRow) => !r.anonymous && (canOpen || !!r.isViewer);
  const hidden = rows.some((r) => r.anonymous);
  const share = (r: LeaderboardRow) =>
    canOpen && shareScope && !r.anonymous ? (
      <ShareWrap
        path={href(r)}
        name={r.name ?? r.login}
        email={r.email || null}
        subject={`Your ${year} on ${shareScope}, wrapped`}
        intro={`Your ${year} on ${shareScope} is wrapped: your commits, ${changes}, reviews, power hour and the nickname you earned.`}
        provider={provider}
      />
    ) : null;

  return (
    <div className="overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--surface)]">
      <div className="flex flex-col gap-3 border-b border-[var(--line)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="display text-3xl">{title}</h2>
        {hidden ? (
          <p className="text-sm text-[var(--muted)]">You see your own rank. Everyone else&apos;s numbers are shown, not their names.</p>
        ) : (
          <label className="relative">
            <span className="sr-only">Search members</span>
            <svg
              viewBox="0 0 24 24"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--muted)]"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search members"
              className="h-11 w-full rounded-full border border-[var(--line)] bg-[var(--bg)] pr-4 pl-10 text-base sm:w-64"
            />
          </label>
        )}
      </div>

      {/* Sort chips: the only sort control on phones, a shortcut on desktop. */}
      <div
        className="flex [scrollbar-width:none] gap-2 overflow-x-auto border-b border-[var(--line)] px-4 py-3 md:hidden"
        role="group"
        aria-label="Rank by"
      >
        {COLUMNS.map((c) => (
          <button
            key={c.key}
            onClick={() => setSort(c.key)}
            aria-pressed={sort === c.key}
            className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${sort === c.key ? "bg-[var(--fg)] text-[var(--bg)]" : "border border-[var(--line)]"}`}
          >
            {c.short}
          </button>
        ))}
      </div>

      {/* Phones: one card per person, showing the ranked metric big. */}
      <ol className="divide-y divide-[var(--line)] md:hidden">
        {visible.map((r) => {
          const rank = rankOf.get(r.login)!;
          const body = (
            <>
              <span className={`display w-8 shrink-0 text-2xl ${rank <= 3 ? "text-vermilion" : "text-[var(--muted)]"}`}>{rank}</span>
              <Avatar row={r} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.name ?? r.login}</span>
                <span className="block truncate text-sm text-[var(--muted)]">
                  {r.commits.toLocaleString("en")} commits · {r.mergedPullRequests} merged · {r.reviewedForOthers} reviews
                </span>
                {r.openPullRequests >= OPEN_PR_FLAG && sort !== "openPullRequests" && (
                  <OpenFlag count={r.openPullRequests} provider={provider} />
                )}
              </span>
              <span className="shrink-0 text-right">
                <span className={`display tabular block text-2xl ${column.flag && r[sort] >= OPEN_PR_FLAG ? "text-vermilion" : ""}`}>
                  {r[sort].toLocaleString("en")}
                </span>
                <span className="block text-xs text-[var(--muted)]">{column.short.toLowerCase()}</span>
              </span>
            </>
          );
          return (
            <li key={r.login} className={`flex items-center pr-2 ${r.isViewer ? "bg-sun/25" : ""}`}>
              {opens(r) ? (
                <Link href={href(r)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 active:bg-[var(--bg)]">
                  {body}
                </Link>
              ) : (
                <div className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3">{body}</div>
              )}
              {share(r)}
            </li>
          );
        })}
      </ol>

      {/* Tablets and up: the full table. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left">
          <thead>
            <tr className="text-xs font-semibold text-[var(--muted)]">
              <th scope="col" className="w-14 py-3 pl-5">
                #
              </th>
              <th scope="col" className="py-3">
                Developer
              </th>
              {COLUMNS.map((c) => (
                <th key={c.key} scope="col" className="py-3 pr-3 text-right lg:pr-5" aria-sort={sort === c.key ? "descending" : "none"}>
                  <button
                    onClick={() => setSort(c.key)}
                    title={c.label}
                    className={`inline-flex h-8 items-center gap-1 rounded-full px-3 whitespace-nowrap ${sort === c.key ? "bg-[var(--fg)] text-[var(--bg)]" : "hover:bg-[var(--line)]"}`}
                  >
                    {c.short}
                    {sort === c.key && <span aria-hidden="true">↓</span>}
                  </button>
                </th>
              ))}
              <th scope="col" className="hidden py-3 pr-5 text-right lg:table-cell">
                Year
              </th>
              {canOpen && shareScope && (
                <th scope="col" className="w-14 py-3 pr-3">
                  <span className="sr-only">Share</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const rank = rankOf.get(r.login)!;
              return (
                <tr key={r.login} className={`group border-t border-[var(--line)] ${r.isViewer ? "bg-sun/25" : "hover:bg-[var(--bg)]"}`}>
                  <td className={`display py-3 pl-5 text-2xl ${rank <= 3 ? "text-vermilion" : "text-[var(--muted)]"}`}>{rank}</td>
                  <td className="py-3">
                    {opens(r) ? (
                      <Link href={href(r)} className="flex items-center gap-3 rounded-lg">
                        <Who row={r} />
                        <span className="ml-1 hidden rounded-full bg-vermilion px-2.5 py-0.5 text-xs font-semibold text-white xl:group-hover:inline">
                          Unwrap
                        </span>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3">
                        <Who row={r} />
                      </div>
                    )}
                  </td>
                  {COLUMNS.map((c) => {
                    const value = r[c.key];
                    const flagged = c.flag && value >= OPEN_PR_FLAG;
                    return (
                      <td key={c.key} className="tabular py-3 pr-3 text-right lg:pr-5">
                        {c.key === sort ? (
                          <div className="flex items-center justify-end gap-3">
                            <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-[var(--line)] xl:block">
                              <div
                                className={`h-full rounded-full ${flagged ? "bg-sun" : "bg-vermilion"}`}
                                style={{ width: `${(value / max) * 100}%` }}
                              />
                            </div>
                            <span className={`font-semibold ${flagged ? "text-vermilion" : ""}`}>{value.toLocaleString("en")}</span>
                          </div>
                        ) : flagged ? (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full bg-sun px-2.5 py-0.5 text-sm font-semibold text-ink"
                            title={`${value} ${changes} still open`}
                          >
                            {value}
                          </span>
                        ) : (
                          <span className="text-[var(--muted)]">{value.toLocaleString("en")}</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="hidden py-3 pr-5 lg:table-cell">
                    <Sparkline values={r.months} />
                  </td>
                  {canOpen && shareScope && <td className="py-1 pr-3">{share(r)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {visible.length === 0 && <p className="px-4 py-10 text-center text-[var(--muted)]">No one matches “{query}”.</p>}

      <p className="border-t border-[var(--line)] px-4 py-3 text-xs text-[var(--muted)]">
        <span className="mr-1.5 inline-block size-2.5 rounded-full bg-sun align-middle" />
        Highlighted: {OPEN_PR_FLAG}+ {changes} still open. Unmerged work is invisible work.
      </p>
    </div>
  );
}

function OpenFlag({ count, provider }: { count: number; provider: Provider }) {
  return (
    <span className="mt-1 inline-flex rounded-full bg-sun px-2 py-0.5 text-xs font-semibold text-ink">
      {count} {provider === "gitlab" ? "MRs" : "PRs"} open
    </span>
  );
}

function Avatar({ row }: { row: LeaderboardRow }) {
  if (row.anonymous) {
    return (
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--line)] text-[var(--muted)]" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
          <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5Z" />
        </svg>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${row.avatarUrl}${row.avatarUrl.includes("?") ? "&" : "?"}s=80`}
      alt=""
      width={40}
      height={40}
      className="size-10 shrink-0 rounded-full bg-[var(--line)]"
    />
  );
}

function Who({ row }: { row: LeaderboardRow }) {
  return (
    <>
      <Avatar row={row} />
      <span className="flex min-w-0 flex-col leading-tight">
        {row.anonymous ? (
          <>
            <span className="truncate font-semibold text-[var(--muted)]">Teammate</span>
            <span className="truncate text-sm text-[var(--muted)]">name hidden</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-2 truncate font-semibold">
              {row.name ?? row.login}
              {row.isViewer && <span className="rounded-full bg-vermilion px-2 py-0.5 text-[11px] font-bold text-white">You</span>}
            </span>
            <span className="truncate text-sm text-[var(--muted)]">@{row.login}</span>
          </>
        )}
      </span>
    </>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="ml-auto flex h-7 w-24 items-end gap-[2px]" role="img" aria-label="Contributions per month">
      {values.map((v, i) => (
        <span
          key={i}
          className="flex-1 rounded-sm bg-[var(--fg)]"
          style={{ height: `${Math.max(6, (v / max) * 100)}%`, opacity: v ? 0.25 + (v / max) * 0.75 : 0.12 }}
        />
      ))}
    </div>
  );
}
